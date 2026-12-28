/**
 * Classify authored source entries whose compiled wrapper no call path reaches.
 * Lean emits `<name>___redArg` when a definition ignores a parameter; generated
 * adapters can reach that worker directly or through a cached value. Classify
 * these paths from retained compiler inputs independently of runtime traces.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateSubtypeEntrySelection } from "./php-wasm-subtype-entry-c.mjs";

const masked = source => source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|^[\t ]*#(?:[^\n\\]|\\[\s\S])*/gmu
	, value => value.replace(/[^\n]/gu, " "));
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const identifier = symbol => `(?<![A-Za-z0-9_])${escaped(symbol)}(?![A-Za-z0-9_])`;

// One brace-closed function definition of an exact symbol, with its source span.
const definition = (input, symbol, match) => {
	let depth = 0, end = match.index + match[0].length - 1;
	for(; end < input.text.length; end++)
	{
		if(input.text[end] === "{") depth++;
		else if(input.text[end] === "}" && --depth === 0) break;
	}
	assert.equal(depth, 0, `closed definition of ${symbol}`);
	const declarator = match.index + match[0].search(new RegExp(identifier(symbol), "u"));
	const body = input.text.slice(match.index, end + 1);
	return { name: input.name, start: match.index, end: end + 1, declarator, body };
};
const definitions = (inputs, symbol) => inputs.flatMap(input => {
	const pattern = new RegExp(`^[A-Za-z_][A-Za-z0-9_* \\t]*${identifier(symbol)}\\s*\\([^{};]*\\)\\s*\\{`, "gmu");
	return [...input.text.matchAll(pattern)].map(match => definition(input, symbol, match));
});

// Every lexical use of a symbol except its definition declarator and top-level prototypes.
const references = (inputs, symbol) => inputs.flatMap(input => {
	const prototypes = new Set([...input.text.matchAll(new RegExp(
		`^(?!return\\b)[A-Za-z_][A-Za-z0-9_* \\t]*(${identifier(symbol)})\\s*\\([^{};()]*\\)\\s*;`, "gmu"))]
		.map(match => match.index + match[0].indexOf(match[1])));
	const declarators = new Set(definitions([input], symbol).map(item => item.declarator));
	return [...input.text.matchAll(new RegExp(identifier(symbol), "gu"))]
		.filter(match => !prototypes.has(match.index) && !declarators.has(match.index))
		.map(match => ({ name: input.name, index: match.index }));
});
const within = (site, spans) => spans.some(span => span.name === site.name
	&& site.index >= span.start && site.index < span.end);

// A closed Lean object takes its initializer as a function pointer.
// Follow just the compiler's linear chain of object cells and nullary workers.
// Every cell, flag and initializer must belong to this definition's C unit.
const onceInitializer = (input, args, owner) => {
	const match = /^\s*&(l_\w+___closed__\d+)\s*,\s*&(\w+)\s*,\s*(\w+)\s*$/u.exec(args);
	assert.ok(match, "expected a closed Lean object cell");
	const [, cell, flag, init] = match;
	assert.equal(flag, cell + "_once");
	assert.equal(init, "_init_" + cell);
	assert.match(cell, owner);
	for(const pattern of [
		`static\\s+lean_object\\s*\\*\\s*${cell}\\s*;`
		, `static\\s+lean_once_cell_t\\s+${flag}\\s*=\\s*LEAN_ONCE_CELL_INITIALIZER\\s*;`
	])
		assert.equal([...input.text.matchAll(new RegExp("^" + pattern, "gmu"))].length, 1
			, `one compiled cell and flag for ${cell}`);
	const definitionsHere = definitions([input], init);
	assert.equal(definitionsHere.length, 1, `one local initializer for ${cell}`);
	assert.match(definitionsHere[0].body, /^static\s+lean_object\s*\*\s*_init_\w+\s*\(\s*void\s*\)/u);
	return definitionsHere[0];
};

const nullaryWorker = (inputs, symbol) => {
	const workers = definitions(inputs, symbol);
	assert.equal(workers.length, 1, `one compiled definition of ${symbol}`);
	assert.match(workers[0].body, /^LEAN_EXPORT\s+lean_object\s*\*\s*l_\w+\s*\(\s*\)/u);
	return workers[0];
};

// Return the only span on this path that calls the source worker. This establishes
// reachability, never a per-call count. Later calls can read the cached object.
const cachedCaller = (input, root, owner, target) => {
	const visited = new Set();
	let current = root;
	while(true)
	{
		assert.ok(!visited.has(current.start), `cycle on the path to ${target}`);
		visited.add(current.start);
		const body = current.body.slice(current.body.indexOf("{"));
		const edges = [...body.matchAll(/\b(\w+)\s*\(([^();]*)\)/gu)]
			.filter(([, fn]) => fn !== "lean_alloc_ctor" && fn !== "lean_ctor_set");
		assert.doesNotMatch(body, /\b(?:if|goto|switch|while|for)\b|[?]|&&|\|\|/u);
		assert.match(body, /\breturn\b[^;]*;[\s}]*$/u);
		assert.equal(body.match(/\breturn\b/gu).length, 1);
		assert.equal(edges.length, 1, `one closed-value dependency on the path to ${target}`);
		const [, symbol, args] = edges[0];
		assert.match(body.slice(0, edges[0].index), /(?:=|\breturn)\s*$/u);
		if(symbol === "lean_obj_once")
		{
			current = onceInitializer(input, args, owner);
			continue;
		}
		assert.equal(args.trim(), "", `nullary reduced worker ${symbol}`);
		if(symbol === target) return current;
		assert.match(symbol, owner);
		assert.ok(symbol.endsWith("___redArg"));
		current = nullaryWorker([input], symbol);
	}
};

const cachedAdapterReaches = (inputs, selected, item, wrapper, target) => {
	const source = inputs.find(input => input.name === wrapper.name);
	const base = item.label.replaceAll(".", "_");
	const sourceOwner = new RegExp(`^l_${escaped(base)}___closed__\\d+$`, "u");
	const fromWrapper = cachedCaller(source, wrapper, sourceOwner, target);
	assert.equal(nullaryWorker(inputs, target).name, source.name);
	const boxed = definitions(inputs, target + "___boxed");
	assert.ok(boxed.length <= 1 && boxed.every(span => span.name === source.name));
	const external = references(inputs, target).filter(site => !within(site, [fromWrapper, ...boxed]));
	// A refusing adapter can compile to a constant, leaving just the source's own helpers.
	if(external.length === 0) return false;
	const adapters = selected.filter(entry => entry.kind === "adapter" && entry.label === item.label);
	assert.equal(adapters.length, 1, `one selected adapter for ${item.label}`);
	const symbol = adapters[0].symbol;
	const roots = definitions(inputs, symbol);
	assert.equal(roots.length, 1, `one compiled adapter ${symbol}`);
	const input = inputs.find(value => value.name === roots[0].name);
	const owner = new RegExp(`^l_\\w+_f__${escaped(symbol.replaceAll("_", "__"))}`
		+ "(?:___redArg)?(?:___closed__\\d+)?$", "u");
	const fromAdapter = cachedCaller(input, roots[0], owner, target);
	assert.ok(external.length === 1 && within(external[0], [fromAdapter])
		, `${target} has one caller on the selected adapter path`);
	return true;
};

/**
 * Classify each selected source that no compiled call path reaches by its marked wrapper.
 * An adapter may reach a reduced-arity worker directly or through a closed
 * value. A source with no adapter path cannot satisfy a planned call.
 *
 * @param inputs - Retained original compiler inputs as `{ name, text }`.
 * @param selected - Complete entry selection compiled from those inputs.
 * @param options - Already classified module-initialized entries.
 * @param options.globalDefinitions - Authored entries compiled as values rather than functions.
 */
export const phpWasmSourceCallTargets = (inputs, selected, { globalDefinitions = [] } = {}) => {
	assert.ok(Array.isArray(inputs) && inputs.length > 0);
	validateSubtypeEntrySelection(selected);
	const prepared = inputs.map(input => {
		assert.match(input?.name, /^\d+-[A-Za-z0-9_.+-]+$/u); assert.equal(typeof input.text, "string");
		return { name: input.name, text: masked(input.text) };
	});
	assert.equal(new Set(prepared.map(input => input.name)).size, prepared.length);
	const globals = new Set(globalDefinitions.map(item => item.symbol));
	const adapters = selected.filter(entry => entry.kind === "adapter")
		.flatMap(entry => definitions(prepared, entry.symbol));
	const reducedArity = [], unreachedSources = [];
	for(const item of selected.filter(entry => entry.kind === "source" && !globals.has(entry.symbol)))
	{
		const wrappers = definitions(prepared, item.symbol);
		assert.equal(wrappers.length, 1, `one compiled definition of ${item.symbol}`);
		const [wrapper] = wrappers;
		if(references(prepared, item.symbol).length > 0) continue;
		const implementation = `l_${item.label.replaceAll(".", "_")}___redArg`;
		if(/\blean_obj_once\s*\(/u.test(wrapper.body))
		{
			if(cachedAdapterReaches(prepared, selected, item, wrapper, implementation))
				reducedArity.push({ ...item, target: implementation });
			else unreachedSources.push({ ...item });
			continue;
		}
		const delegated = [...wrapper.body.matchAll(/(?<![A-Za-z0-9_])l_[A-Za-z0-9_]+(?=\s*\()/gu)].map(match => match[0]);
		if(delegated.length === 0)
		{
			unreachedSources.push({ symbol: item.symbol, kind: item.kind, label: item.label });
			continue;
		}
		assert.deepEqual(delegated, [implementation], `${item.symbol} is unreachable without one reduced-arity target`);
		assert.equal(definitions(prepared, implementation).length, 1, `one compiled definition of ${implementation}`);
		const boxed = definitions(prepared, `${implementation}___boxed`);
		const sites = references(prepared, implementation);
		const adapterSites = sites.filter(site => within(site, adapters));
		assert.ok(adapterSites.length > 0, `${implementation} is called by a selected generated adapter`);
		assert.deepEqual(sites.filter(site => !within(site, [wrapper, ...adapters, ...boxed])), []
			, `${implementation} has no unclassified caller`);
		reducedArity.push({ symbol: item.symbol, kind: item.kind, label: item.label, target: implementation });
	}
	return { reducedArity, unreachedSources };
};

/**
 * Return selected sources reached only through a reduced-arity implementation.
 *
 * @param inputs - Retained original compiler inputs as `{ name, text }`.
 * @param selected - Complete entry selection compiled from those inputs.
 * @param options - Already classified module-initialized entries.
 */
export const phpWasmReducedArityTargets = (inputs, selected, options) =>
	phpWasmSourceCallTargets(inputs, selected, options).reducedArity;

/**
 * Classify one retained probe build from its own compiler inputs and observer record.
 *
 * @param recordRoot - Build record directory holding `c-inputs/`.
 * @param observation - Completed observer snapshot for that build.
 */
export const phpWasmEntryBuildClassifications = async (recordRoot, observation) => {
	assert.ok(Array.isArray(observation?.compiled) && observation.compiled.length > 0);
	const inputs = await Promise.all(observation.compiled.map(async item => {
		const text = await readFile(join(recordRoot, "c-inputs", item.name), "utf8");
		return { name: item.name, text };
	}));
	const globalDefinitions = structuredClone(observation.globalDefinitions ?? []);
	return {
		globalDefinitions
		, ...phpWasmSourceCallTargets(inputs, observation.selected, { globalDefinitions })
	};
};

/**
 * Independent plan controls for graph and flat copied entry families.
 *
 * @file
 */
import assert from "node:assert/strict";
import test from "node:test";
import { componentRecordDefinitions } from "../../src/abi/component-records.mjs";
import { nominalPrimitiveSubtypeFields } from "./nominal-primitive-subtype-fixture.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import {
	nominalPrimitiveSubtypePhpWasmReview
} from "./nominal-primitive-subtype-php-wasm-fixture.mjs";
import {
	recursiveCheckedRecordPhpWasmReview
} from "./recursive-checked-record-php-wasm-fixture.mjs";
import {
	phpWasmIndexedRefinementEntryFamilies, phpWasmIndexedRefinementEntrySpec
} from "./php-wasm-indexed-refinement-entry-fixtures.mjs";
import { phpWasmSourceCallTargets } from "./php-wasm-entry-call-targets.mjs";
import { phpWasmRefinementEntryPlan } from "./php-wasm-refinement-entry-plan.mjs";
import { phpWasmGraphRefinementEntrySelection } from "./php-wasm-refinement-entry-selection.mjs";
import { phpWasmRefinementEntrySource } from "./php-wasm-refinement-entry-source.mjs";
import { phpWasmRefinementEntrySourceFixture } from "./php-wasm-refinement-entry-source-fixtures.mjs";
import { recursiveSubtypeReview } from "./recursive-subtype-fixture.mjs";
import { readFile } from "node:fs/promises";

const fixtureModel = family => {
	const nominal = family.startsWith("nominal-");
	const indexed = phpWasmIndexedRefinementEntryFamilies.includes(family);
	const indexedSpec = indexed ? phpWasmIndexedRefinementEntrySpec(family, "reviewed") : null;
	const bindingIr = indexed ? indexedSpec.review : nominal
		? nominalPrimitiveSubtypePhpWasmReview(family === "nominal-result-only" ? "result-only" : "full")
		: family === "recursive-subtype" ? recursiveSubtypeReview()
			: recursiveCheckedRecordPhpWasmReview("recursive");
	const module = indexed ? indexedSpec.module : nominal ? "NominalPrimitiveSubtypes"
		: family === "recursive-subtype" ? "RecursiveSubtypes" : "RecursiveCheckedRecords";
	const exports = bindingIr.declarations.map(item => ({
		bindingId: item.id
		, symbol: `lean_bridge_${sha256(bindingIr.component.id + "\0" + item.id).slice(0, 24)}`
		, parameters: item.parameters.map(site => site.type)
		, result: item.result.type, resultMode: item.resultMode
	}));
	const copiedGraph = { schemaVersion: 1
		, types: componentRecordDefinitions(bindingIr, true), exports };
	return {
		schemaVersion: 5, profile: "php-wasm-copied-v1"
		, pointerBits: 32, byteOrder: "little", component: bindingIr.component
		, bindingIr, copiedGraph
		, exports: bindingIr.declarations.map((declaration, index) => ({
			bindingId: declaration.id, symbol: `${exports[index].symbol}_lean`
			, name: declaration.source.declaration, module
			, parameters: declaration.parameters.map(() => ({}))
			, ...declaration.source.extensions["lean-lang.org/refinements"] ? {
				refinements: declaration.source.extensions["lean-lang.org/refinements"]
			} : {}
		}))
	};
};

const flatPlanSelection = (family, sourceEntries) => {
	const ir = phpWasmIndexedRefinementEntrySpec(family, "reviewed").review;
	const selected = structuredClone(sourceEntries), lean = [];
	const checked = value => {
		const values = [];
		const visit = item => {
			if(!item || typeof item !== "object") return;
			if(item.kind === "checked-record" && typeof item.constructor === "string")
				values.push(item.constructor);
			else for(const child of Object.values(item))
				if(Array.isArray(child)) child.forEach(visit); else visit(child);
		};
		visit(value); return values;
	};
	for(const [index, declaration] of ir.declarations.entries())
	{
		selected.push({ symbol: `lb_call${index}`, kind: "public", label: declaration.name });
		const adapter = `lb_flat_adapter_${index}`;
		selected.push({ symbol: adapter, kind: "adapter", label: declaration.source.declaration });
		lean.push(`@[export ${adapter}]`, `def adapter${index} := _root_.${declaration.source.declaration}`);
		const trees = declaration.source.extensions["lean-lang.org/refinements"]?.parameters ?? [];
		for(const [parameter, tree] of trees.entries()) for(const [leaf, constructor] of checked(tree).entries())
		{
			const suffix = leaf || tree?.kind !== "checked-record" ? `_${leaf}` : "";
			const symbol = `lb_flat_adapter_${index}_refinement_${parameter}${suffix}`;
			selected.push({ symbol, kind: "validator"
				, label: `${declaration.source.declaration}:refinement_${parameter}${suffix}` });
			lean.push(`@[export ${symbol}]`, `def validator${index}_${parameter}_${leaf} := _root_.${constructor}`);
		}
	}
	return { selected, generated: { leanSource: lean.join("\n") + "\n" } };
};

// The installed nominal package is flat: one validator per refined field position.
const nominalPositions = Object.freeze({
	echoA: [["0", "A"]]
	, combine: [["0", "A"], ["1", "B"]]
	, echoEventA: [["0_1_0", "A"]]
});
const nominalPlanSelection = sourceEntries => {
	const selected = structuredClone(sourceEntries), lean = [];
	const exports = ["echoA", "combine", "echoEventA", "produce", "producePair", "produceGroup", "wordBits"];
	for(const [index, name] of exports.entries())
	{
		const adapter = `lb_nominal_adapter_${index}`;
		selected.push({ symbol: `lb_call${index}`, kind: "public", label: name }
			, { symbol: adapter, kind: "adapter", label: `NominalPrimitiveSubtypes.${name}` });
		lean.push(`@[export ${adapter}]`, `def adapter${index} := _root_.NominalPrimitiveSubtypes.${name}`);
		for(const [prefix, suffix] of nominalPositions[name] ?? [])
			for(const [field, item] of nominalPrimitiveSubtypeFields.entries())
			{
				const symbol = `${adapter}_refinement_${prefix}_${field}`;
				selected.push({ symbol, kind: "validator"
					, label: `NominalPrimitiveSubtypes.${name}:refinement_${prefix}_${field}` });
				lean.push(`@[export ${symbol}]`
					, `def check${index}_${prefix}_${field} := _root_.NominalPrimitiveSubtypes.${item.constructor}${suffix}`);
			}
	}
	return { selected, generated: { leanSource: lean.join("\n") + "\n" } };
};

const plan = async family => {
	const marker = phpWasmRefinementEntrySourceFixture(family);
	const source = phpWasmRefinementEntrySource(await readFile(marker.path, "utf8"), marker);
	const selection = phpWasmIndexedRefinementEntryFamilies.includes(family)
		? flatPlanSelection(family, source.entries)
		: family.startsWith("nominal-") ? nominalPlanSelection(source.entries)
			: phpWasmGraphRefinementEntrySelection(fixtureModel(family), source.entries);
	return phpWasmRefinementEntryPlan(family, selection.selected, selection.generated.leanSource);
};

test("every graph entry family has a closed semantic call plan", async () => {
	for(const family of [
		"nominal-full", "nominal-result-only", "recursive-subtype"
		, "recursive-checked-record"
	]) {
		const value = await plan(family);
		assert.equal(value.family, family); assert.equal(value.scope, "separate-instrumented-probe");
		assert.ok(value.selected.length > value.cases.length);
		assert.ok(value.cases.every(item => item.call.counts.adapter === (item.outcome === "accepted" ? 1 : 0)));
		assert.ok(value.cases.every(item => item.call.counts.source > 0 === (item.outcome === "accepted")));
		assert.ok(value.cases.some(item => item.control === "constructor-free"));
		if(family !== "nominal-result-only")
		{
			assert.ok(value.cases.some(item => item.control === "first-refusal" && item.outcome === "refused"));
			assert.ok(value.cases.some(item => item.control === "recovery" && item.outcome === "accepted"));
			assert.ok(value.cases.some(item => item.control === "active-branch" || item.control === "repeated-fields"));
		}
		else assert.ok(value.cases.every(item => item.call.counts.constructor === 0));
	}
});

test("checked-record refusal plans name compiler-authenticated diagnostic validators", async () => {
	const value = await plan("recursive-checked-record");
	const first = value.cases.find(item => item.control === "first-refusal");
	const record = value.cases.find(item => item.control === "record-refusal");
	assert.equal(first.call.entries.filter(item => item.label.includes(":graph_refinement_0_")).length, 2);
	assert.equal(record.call.entries.filter(item => item.label.includes(":graph_refinement_0_")).length, 2);
	assert.notDeepEqual(first.call.entries, record.call.entries);
	for(const item of [...first.call.entries, ...record.call.entries].filter(item => item.kind === "validator"))
		assert.ok(value.selected.some(selected => selected.kind === item.kind && selected.label === item.label));
});

test("dependent, indexed and zero-payload plans separate checks from proof-erased results", async () => {
	for(const family of phpWasmIndexedRefinementEntryFamilies)
	{
		const value = await plan(family);
		assert.equal(value.family, family);
		assert.ok(value.cases.every(item => item.call.counts.source > 0
			=== (item.outcome === "accepted")));
		assert.ok(value.cases.every(item => item.call.counts.adapter
			=== (item.outcome === "accepted" ? 1 : 0)));
		if(family.endsWith("-result-only"))
			assert.ok(value.cases.every(item => item.call.counts.constructor === 0));
		else
		{
			assert.ok(value.cases.some(item => item.outcome === "refused"));
			assert.ok(value.cases.some(item => item.call.counts.constructor > 0));
		}
	}
	const dependent = await plan("dependent-full");
	const dependentRefusal = dependent.cases.find(item => item.control === "first-refusal");
	assert.ok(dependentRefusal.call.entries.some(item => item.label.includes(":refinement_0")));
	assert.ok(dependentRefusal.call.entries.every(item => !item.label.includes(":graph_refinement_")));
	const indexed = await plan("value-index-full");
	for(const control of ["bool-refusal", "string-refusal", "nat-refusal"])
		assert.ok(indexed.cases.find(item => item.control === control)
			.call.entries.some(item => item.label.includes(":refinement_0")), control);
	const empty = await plan("zero-payload-full");
	assert.ok(empty.cases.find(item => item.control === "first-refusal")
		.call.entries.some(item => item.kind === "constructor"
			&& item.label.endsWith(".mkAbsent")));
	assert.equal(empty.cases.find(item => item.control === "inactive-branch")
		.call.entries.filter(item => item.kind === "validator").length, 0);
	assert.equal(empty.cases.find(item => item.control === "active-branch")
		.call.entries.filter(item => item.kind === "validator").length, 1);
});

test("graph entry plans refuse incomplete compiler selections and generated source drift", async () => {
	const family = "recursive-checked-record", marker = phpWasmRefinementEntrySourceFixture(family);
	const source = phpWasmRefinementEntrySource(await readFile(marker.path, "utf8"), marker);
	const selection = phpWasmGraphRefinementEntrySelection(fixtureModel(family), source.entries);
	for(const selected of [selection.selected.slice(1), selection.selected.filter(item => item.kind !== "constructor")])
		assert.throws(() => phpWasmRefinementEntryPlan(family, selected, selection.generated.leanSource));
	assert.throws(() => phpWasmRefinementEntryPlan(family, selection.selected
		, selection.generated.leanSource.replace("_root_.RecursiveCheckedRecords.mkPacket", "_root_.RecursiveCheckedRecords.changed")));
});

const graphSelection = async family => {
	const marker = phpWasmRefinementEntrySourceFixture(family);
	const source = phpWasmRefinementEntrySource(await readFile(marker.path, "utf8"), marker);
	return phpWasmGraphRefinementEntrySelection(fixtureModel(family), source.entries);
};
const labels = item => item.call.entries.map(entry => `${entry.kind}:${entry.label.replace(/_[a-f0-9]{20}$/u, "")}`);

const nestedNominalEventSelection = async () => {
	const marker = phpWasmRefinementEntrySourceFixture("nominal-full");
	const selection = nominalPlanSelection(phpWasmRefinementEntrySource(
		await readFile(marker.path, "utf8"), marker).entries);
	const base = "NominalPrimitiveSubtypes.echoEventA:refinement_0";
	const selected = [...selection.selected];
	const source = [selection.generated.leanSource];
	const constructors = nominalPrimitiveSubtypeFields.map(item => item.constructor + "A");
	for(const [branch, path] of [["choices", "2_0_0_0_0"]])
		constructors.forEach((constructor, index) => {
			const symbol = `lb_plan_echo_event_a_${branch}_${index}`;
			selected.push({ symbol, kind: "validator", label: `${base}_${path}_${index}` });
			source.push(`@[export ${symbol}]`, `def ${symbol} := _root_.NominalPrimitiveSubtypes.${constructor}`, "");
		});
	return { selected, leanSource: source.join("\n"), constructors, base };
};

test("flat nominal active variants select every leaf validator from only the active branch", async () => {
	const fixture = await nestedNominalEventSelection();
	const create = (selected = fixture.selected, source = fixture.leanSource) =>
		phpWasmRefinementEntryPlan("nominal-full", selected, source);
	const active = create().cases.find(item => item.control === "active-branch");
	const validators = active.call.entries.filter(item => item.kind === "validator"
		&& item.label.includes(":refinement_"));
	assert.equal(validators.length, fixture.constructors.length);
	assert.deepEqual(validators.map(item => item.label), fixture.constructors.map((_, index) =>
		`NominalPrimitiveSubtypes.echoEventA:refinement_0_1_0_${index}`));
	assert.ok(validators.every(item => !item.label.includes(":refinement_0_2_")));
	for(const [index, validator] of validators.entries())
	{
		const position = active.call.entries.indexOf(validator);
		assert.deepEqual(active.call.entries[position + 1], {
			kind: "constructor"
			, label: `NominalPrimitiveSubtypes.${fixture.constructors[index]}`
		});
	}
	const inactive = create().cases.find(item => item.control === "inactive-branch");
	assert.equal(inactive.call.entries.filter(item => item.kind === "validator"
		&& item.label.includes(":refinement_")).length, 0);
	const firstBox = `${fixture.base}_1_0_0`, firstChoice = `${fixture.base}_2_0_0_0_0_0`;
	assert.throws(() => create(fixture.selected.filter(item => item.label !== firstBox)));
	assert.throws(() => create(fixture.selected.filter(item => !item.label.startsWith(`${fixture.base}_1_0_`))));
	const swapped = fixture.selected.map(item => item.label === firstBox ? { ...item, label: `${fixture.base}_1_0_1` }
		: item.label === `${fixture.base}_1_0_1` ? { ...item, label: firstBox } : item);
	assert.throws(() => create(swapped));
	assert.ok(fixture.selected.some(item => item.label === firstChoice));
});

test("graph-carried recursive plans follow the generated per-position validation order", async () => {
	const subtype = await plan("recursive-subtype");
	const byControl = Object.fromEntries(subtype.cases.map(item => [item.control, item]));
	const check = "validator:RecursiveSubtypes.first:graph_refinement_0";
	assert.deepEqual(labels(byControl.direct), [
		check, "constructor:RecursiveSubtypes.plusOne"
		, check, "constructor:RecursiveSubtypes.plusOne"
		, "adapter:RecursiveSubtypes.first", "constructor:RecursiveSubtypes.plusOne"
		, "constructor:RecursiveSubtypes.plusOne", "source:RecursiveSubtypes.first"
	]);
	assert.deepEqual(labels(byControl["first-refusal"]), labels(byControl.direct).slice(0, 4));
	assert.deepEqual(labels(byControl["inactive-branch"]), ["adapter:RecursiveSubtypes.echo", "source:RecursiveSubtypes.echo"]);
	assert.deepEqual(labels(byControl["constructor-free"]), ["adapter:RecursiveSubtypes.produce", "source:RecursiveSubtypes.produce"]);
	assert.ok(subtype.cases.every(item => !item.call.entries.some(entry =>
		/:(?:fin_guard|refinement)_0$/u.test(entry.label))), "graph transports never reach flat validators");
	const record = Object.fromEntries((await plan("recursive-checked-record")).cases.map(item => [item.control, item]));
	const [leaf, packet] = [labels(record.direct)[0], labels(record.direct)[2]];
	assert.notEqual(record.direct.call.entries[0].label, record.direct.call.entries[2].label);
	assert.deepEqual(labels(record.direct), [
		leaf, "constructor:RecursiveCheckedRecords.plusOne"
		, packet, "constructor:RecursiveCheckedRecords.plusOne"
		, "constructor:RecursiveCheckedRecords.mkPacket"
		, "adapter:RecursiveCheckedRecords.first"
		, "constructor:RecursiveCheckedRecords.plusOne"
		, "constructor:RecursiveCheckedRecords.mkPacket"
		, "source:RecursiveCheckedRecords.first"
	]);
	assert.deepEqual(labels(record["first-refusal"]), [
		leaf, "constructor:RecursiveCheckedRecords.plusOne"
		, leaf, "constructor:RecursiveCheckedRecords.plusOne"
	]);
	assert.deepEqual(labels(record["record-refusal"]), labels(record.direct).slice(0, 5));
	assert.deepEqual(labels(record["inactive-branch"]), ["adapter:RecursiveCheckedRecords.groups", "source:RecursiveCheckedRecords.groups"]);
});

test("graph-carried plans refuse flat selections and generated conversion drift", async () => {
	for(const family of ["recursive-subtype", "recursive-checked-record"])
	{
		const selection = await graphSelection(family), source = selection.generated.leanSource;
		const namespace = family === "recursive-subtype" ? "RecursiveSubtypes" : "RecursiveCheckedRecords";
		const adapter = selection.selected.find(item => item.kind === "adapter" && item.label === `${namespace}.first`);
		const block = source.slice(source.indexOf(`@[export ${adapter.symbol}]`));
		const flat = selection.selected.map(item => item.kind === "public"
			? { ...item, symbol: item.symbol.replace(/^lg_/u, "lb_") } : item);
		const via = block.match(/\b(LbErased\.[A-Za-z0-9_.]+\.via_[a-f0-9]+)\b/u)[1];
		const header = source.indexOf(`def ${via} `), end = source.indexOf("\ndef ", header + 4);
		const unrecursive = source.slice(0, header) + source.slice(header, end)
			.replace(new RegExp(`(:=[^]*)${via.replaceAll(".", "\\.")}`, "u"), "$1id")
			+ source.slice(end);
		assert.notEqual(unrecursive, source);
		for(const [label, selected, lean] of [
			["flat public entries", flat, source]
			, ["missing graph validators", selection.selected.filter(item => !item.label.includes(":graph_refinement_")), source]
			, ["conversion without recursion", selection.selected, unrecursive]
			, ["conversion without a selected constructor", selection.selected
				, source.replaceAll(family === "recursive-subtype" ? "_root_.RecursiveSubtypes.plusOne " : "_root_.RecursiveCheckedRecords.mkPacket "
					, "_root_.changed ")]
		]) assert.throws(() => phpWasmRefinementEntryPlan(family, selected, lean), label);
	}
});

test("module-initialized authored entries leave the per-call trace", async () => {
	const family = "zero-payload-full", marker = phpWasmRefinementEntrySourceFixture(family);
	const source = phpWasmRefinementEntrySource(await readFile(marker.path, "utf8"), marker);
	const selection = flatPlanSelection(family, source.entries);
	const witness = selection.selected.find(item => item.kind === "constructor" && item.label.endsWith(".mkWitness"));
	const value = phpWasmRefinementEntryPlan(family, selection.selected, selection.generated.leanSource
		, { globalDefinitions: [witness] });
	assert.deepEqual(value.globals, [witness]);
	const direct = value.cases.find(item => item.control === "direct");
	assert.deepEqual(direct.moduleInitialized, [witness.label]);
	assert.ok(value.cases.every(item => !item.call.entries.some(entry => entry.label === witness.label)));
	assert.ok(value.cases.some(item => !Object.hasOwn(item, "moduleInitialized")));
	const baseline = phpWasmRefinementEntryPlan(family, selection.selected, selection.generated.leanSource);
	assert.equal(Object.hasOwn(baseline, "globals"), false);
	assert.equal(baseline.cases.find(item => item.control === "direct").call.counts.constructor
		, direct.call.counts.constructor + 2);
	const nominal = await plan("nominal-result-only");
	const wordBits = nominal.selected.find(item => item.kind === "source" && item.label.endsWith(".wordBits"));
	const nominalMarker = phpWasmRefinementEntrySourceFixture("nominal-result-only");
	const nominalSelection = nominalPlanSelection(phpWasmRefinementEntrySource(
		await readFile(nominalMarker.path, "utf8"), nominalMarker).entries);
	const free = phpWasmRefinementEntryPlan("nominal-result-only", nominalSelection.selected
		, nominalSelection.generated.leanSource, { globalDefinitions: [wordBits] })
		.cases.find(item => item.control === "constructor-free");
	assert.deepEqual(free.moduleInitialized, [wordBits.label]);
	assert.equal(free.call.counts.source, 0);
	for(const globals of [
		[{ ...witness, symbol: "missing" }], [{ ...witness, kind: "adapter" }]
		, [witness, witness]
		, [selection.selected.find(item => item.kind === "adapter")]
	]) assert.throws(() => phpWasmRefinementEntryPlan(family, selection.selected, selection.generated.leanSource
		, { globalDefinitions: globals }));
});

test("nominal result-only calls follow the compiled shared-result sequence", async () => {
	const value = await plan("nominal-result-only");
	const repeated = value.cases.find(item => item.control === "repeated-result");
	assert.deepEqual(labels(repeated).filter(item => !item.startsWith("validator:")), [
		"adapter:NominalPrimitiveSubtypes.producePair"
		, "source:NominalPrimitiveSubtypes.producePair"
		, "source:NominalPrimitiveSubtypes.produceGroup"
		, "source:NominalPrimitiveSubtypes.produce"
	]);
});

test("a refused-only source no compiled call reaches leaves the plan unchanged", async () => {
	const family = "zero-payload-full", marker = phpWasmRefinementEntrySourceFixture(family);
	const source = phpWasmRefinementEntrySource(await readFile(marker.path, "utf8"), marker);
	const selection = flatPlanSelection(family, source.entries);
	const absent = selection.selected.find(item => item.kind === "source" && item.label.endsWith(".absentCount"));
	const witness = selection.selected.find(item => item.kind === "source" && item.label.endsWith(".witnessCount"));
	const plan = options => phpWasmRefinementEntryPlan(family, selection.selected
		, selection.generated.leanSource, options);
	assert.deepEqual(plan({ unreachedSources: [absent] }), plan());
	assert.throws(() => plan({ unreachedSources: [witness] }), /no compiled call reaches/u);
	const reduced = { ...absent, target: "l_ZeroPayloadCheckedRecords_absentCount___redArg" };
	assert.throws(() => plan({ unreachedSources: [absent], reducedArity: [reduced] })
		, /one classification/u);
});

test("flat nominal plans check every authored field at its own position", async () => {
	const value = Object.fromEntries((await plan("nominal-full")).cases.map(item => [item.control, item]));
	const fields = nominalPrimitiveSubtypeFields.length;
	assert.equal(value.direct.call.counts.validator, fields);
	assert.deepEqual(value.direct.call.entries.slice(0, 4).map(entry => entry.label), [
		"NominalPrimitiveSubtypes.echoA:refinement_0_0"
		, "NominalPrimitiveSubtypes.unitA"
		, "NominalPrimitiveSubtypes.echoA:refinement_0_1"
		, "NominalPrimitiveSubtypes.boolA"
	]);
	assert.equal(value["repeated-fields"].call.counts.validator, 2 * fields);
	assert.equal(value["first-refusal"].call.entries.at(-1).label, "NominalPrimitiveSubtypes.isizeA");
	assert.equal(value["active-branch"].call.entries[0].label
		, "NominalPrimitiveSubtypes.echoEventA:refinement_0_1_0_0");
	assert.equal(value["inactive-branch"].call.counts.validator, 0);
	const marker = phpWasmRefinementEntrySourceFixture("nominal-full");
	const selection = nominalPlanSelection(phpWasmRefinementEntrySource(await readFile(marker.path, "utf8"), marker).entries);
	const drop = selection.selected.filter(item => item.label !== "NominalPrimitiveSubtypes.echoA:refinement_0_3");
	const crossed = selection.generated.leanSource.replace("_root_.NominalPrimitiveSubtypes.boolA\n"
		, "_root_.NominalPrimitiveSubtypes.unitA\n");
	for(const [label, selected, lean] of [
		["missing position", drop, selection.generated.leanSource]
		, ["validator checks another field", selection.selected, crossed]
	]) assert.throws(() => phpWasmRefinementEntryPlan("nominal-full", selected, lean), label);
});

test("cached reduced workers require both the marked wrapper and the selected adapter path", () => {
	const source = { symbol: "probe_count", label: "Probe.count", kind: "source" };
	const adapter = { symbol: "lb_count", label: source.label, kind: "adapter" };
	const target = "l_Probe_count___redArg", worker = "l_Generated_f__lb__count___redArg";
	const value = "l_Probe_count___closed__0", outer = "l_Generated_f__lb__count___closed__0";
	const inner = worker + "___closed__0";
	const once = name => `lean_obj_once(&${name}, &${name}_once, _init_${name})`;
	const cell = (name, expr) => `static lean_once_cell_t ${name}_once = LEAN_ONCE_CELL_INITIALIZER;
static lean_object* ${name};
static lean_object* _init_${name}(void){ return ${expr}; }
`;
	const lean = `LEAN_EXPORT lean_object* ${target}(){ return lean_box(1); }
LEAN_EXPORT lean_object* ${target}___boxed(lean_object* x){ return ${target}(); }
${cell(value, target + "()")}LEAN_EXPORT lean_object* probe_count(lean_object* x){ return ${once(value)}; }`;
	const glue = `lean_object* ${target}();
${cell(inner, target + "()")}LEAN_EXPORT lean_object* ${worker}(){ return ${once(inner)}; }
${cell(outer, worker + "()")}LEAN_EXPORT lean_object* lb_count(lean_object* x){ return ${once(outer)}; }`;
	const classify = (src, generated, selected = [source, adapter]) => phpWasmSourceCallTargets([
		{ name: "1-Probe.c", text: src }, { name: "2-adapter.c", text: generated }
	], selected);
	const expected = { reducedArity: [{ ...source, target }], unreachedSources: [] };
	assert.deepEqual(classify(lean, glue), expected);
	assert.deepEqual(classify(lean, glue.replace(once(outer), once(inner))), expected);
	assert.deepEqual(classify(lean, glue.replace(`return ${target}();`
		, `/* return ${target}(); */ return lean_box(0);`)), {
		reducedArity: [], unreachedSources: [source]}
	);
	assert.throws(() => classify(lean, glue, [source, { ...adapter, label: "Probe.other" }]));
	assert.throws(() => classify(lean.replace(once(value), once(outer)), glue));
	assert.throws(() => classify(lean.replace(cell(value, target + "()")
		, cell(value, "l_Probe_other___redArg()")), glue));
	for(const [from, to] of [
		[`&${outer}_once`, `&${inner}_once`]
		, [`_init_${outer})`, `_init_${inner})`]
		, ["LEAN_ONCE_CELL_INITIALIZER", "0"]
		, [`_init_${inner}(void)`, "unrelated(void)"]
		, [`return ${worker}();`, `return ${once(outer)};`]
		, [`return ${worker}();`, `return l_Unknown___redArg();`]
		, [`return ${worker}();`, `${worker}(); return ${worker}();`]
		, [`return ${once(outer)};`, `if (x) return ${once(outer)};`]
		, [`return ${once(outer)};`, "return lean_box(0);"]
	]) {
		assert.ok(glue.includes(from));
		assert.throws(() => classify(lean, glue.replace(from, to)), from);
	}
	for(const extra of [
		cell(inner, target + "()")
		, `lean_object* other(void){\nreturn ${target}();\n}`
		, `LEAN_EXPORT lean_object* ${target}(){ return lean_box(1); }`
	]) assert.throws(() => classify(lean, glue + "\n" + extra));
});

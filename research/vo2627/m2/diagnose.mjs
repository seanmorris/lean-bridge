/**
 * Validate identities, application edges and site obligations.
 *
 * @file
 */

// Public spellings attach to uses. Every stored field and every type
// argument is checked against a complete application, even on a cache hit.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { analyzeGraph } from './graph.mjs';
/**
 * Serialize a complete tuple with a fixed property order.
 *
 * @param value - Closed compiler data.
 */
export const canonical = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
	? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]])) : item);
/**
 * Compute the index of a serialized tuple or evidence file.
 *
 * @param bytes - Bytes or UTF-8 text.
 */
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = (code, path, detail) => { throw Object.assign(new Error(path + ' - ' + detail), { code, path }); };
const order = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
// Only compare with the freshly compiled authority. Never take a digest or
// a structurally well-formed graph supplied by a caller as proof.
/**
 * Report the first mismatch with fresh compiler evidence.
 *
 * @param authority - Compiled reference.
 * @param candidate - Parsed saved observations.
 */
export function compareEvidence(authority, candidate)
{
	let work = 0;
	/**
	 * Compare an evidence subtree within the shared work budget.
	 *
	 * @param a - Reference value.
	 * @param b - Candidate value.
	 * @param path - Qualified location.
	 * @param depth - Current nesting.
	 */
	function visit(a, b, path, depth)
	{
		if(++work > 100000 || depth > 128)
			fail('budget', path, 'comparison limit');
		if(a === b)
			return;
		if(!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
			fail('drift', path, 'differs from compiler');
		for(const key of Object.keys(a))
		{
			const site = path + (Array.isArray(a) ? '[' + key + ']' : '.' + key);
			if(!Object.hasOwn(b, key))
				fail('missing', site, 'missing evidence');
			visit(a[key], b[key], site, depth + 1);
		}
		for(const key of Object.keys(b))
			if(!Object.hasOwn(a, key))
				fail('extra', path + '.' + key, 'unexpected evidence');
	}
	visit(authority, candidate, 'compiler', 0);
}
/**
 * Intern each checked tuple and retain all site spellings separately.
 *
 * @param rows - Compiler observations per declaration.
 * @param makeId - Digest function used only for lookup.
 */
function indexFacts(rows, makeId)
{
	const table = new Map(), byTuple = new Map(), definitions = new Map(), bindings = [];
	const roots = new Set(), aliases = new Map();
	const bind = (name, id, path) => {
		if(!name)
			return;
		if(aliases.has(name) && aliases.get(name) !== id)
			fail('alias-conflict', path, name);
		aliases.set(name, id);
	};
	for(const { path, ok } of rows)
	{
		if(!ok)
			continue;
		if(ok.source.declaration !== path)
			fail('source', path, 'declaration mismatch');
		const ids = ok.nodes.map(({ key }, i) => {
			const at = path + '.nodes[' + i + ']';
			const bytes = canonical(key);
			const id = makeId(bytes);
			if(table.has(id) && table.get(id) !== bytes)
				fail('collision', at, 'full tuples differ');
			table.set(id, bytes);
			byTuple.set(bytes, id);
			return id;
		});
		if(ids.length !== new Set(ids).size)
			fail('duplicate', path, 'duplicate local application');
		const resolve = (i, at) => {
			if(!Number.isSafeInteger(i) || i < 0 || i >= ids.length)
				fail('reference', at, 'missing local node');
			return ids[i];
		};
		const sites = ok.uses.map(({ ref, ...u }) => {
			const id = resolve(ref, u.site);
			roots.add(id);
			bind(u.alias, id, u.site);
			const argumentAliases = u.arguments.map(({ site, alias, key }) => {
				const to = byTuple.get(canonical(key));
				if(!to || !ids.includes(to))
					fail('argument', site, 'unbound argument alias');
				bind(alias, to, site);
				return { site, alias, id: to };
			});
			return { ...u, arguments: argumentAliases, id };
		});
		const spellings = [];
		const local = ok.nodes.map(({ key, edges, constructors, erased, flags }, i) => {
			const id = ids[i], at = path + '.nodes[' + i + ']';
			const links = edges.map(({ ref, alias, ...edge }) => {
				const site = at + '.' + edge.label;
				const to = resolve(ref, site);
				if(alias)
				{
					bind(alias, to, site);
					spellings.push({ from: id, kind: edge.kind, label: edge.label, alias, to });
				}
				if(edge.kind === 'parent')
				{
					if(key.origin.declaration === edge.parent || ok.nodes[ref].key.origin.declaration !== edge.parent)
						fail('parent', site, 'incorrect parent declaration');
					for(const name of edge.choices)
						bind(name, to, site);
				}
				return { ...edge, to };
			});
			const args = key.arguments.flatMap((a, n) => a.kind === 'type'
				? [[`arguments[${n}]`, byTuple.get(canonical(a.key))]] : []);
			const provenance = links.filter(e => e.kind === 'provenance').map(e => [e.label, e.to]);
			if(!isDeepStrictEqual(provenance, args))
				fail('provenance', at, 'argument edge mismatch');
			const node = { id, key, edges: links, constructors, erased, flags };
			if(definitions.has(id) && !isDeepStrictEqual(definitions.get(id), node))
				fail('conflict', at, 'one tuple has incompatible definitions');
			definitions.set(id, node);
			return node;
		});
		// Global reachability alone could hide an extra local definition that
		// legitimately occurs in another declaration.
		analyzeGraph({ nodes: local, roots: [...new Set(sites.map(s => s.id))] });
		bindings.push({ path, sites, spellings });
	}
	return {
		nodes: [...definitions.values()].sort(order)
		, bindings
		, roots: [...roots].sort()
		, aliases: [...aliases].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, id]) => ({ name, id })) };
}
/**
 * Find the shortest qualified path to a propagated requirement.
 *
 * @param nodes - Definition map.
 * @param use - Starting site.
 * @param condition - Test for the requested evidence.
 */
function trace(nodes, use, condition)
{
	const queue = [{ id: use.id, path: use.site }], visited = new Set([use.id]);
	for(const { id, path } of queue)
	{
		const n = nodes.get(id);
		if(condition(n))
			return path;
		for(const e of n.edges)
			if(!visited.has(e.to))
			{
				visited.add(e.to);
				queue.push({ id: e.to, path: path + '.' + e.label });
			}
	}
	fail('witness', use.site, 'missing obligation witness');
}
export const approvedInputs = Object.freeze({
	'Probe.checked.parameters[0]': 'Probe.accept'
	, 'Cases.twice.parameters[0]': 'Probe.accept'
	, 'Cases.twice.parameters[1]': 'Probe.accept'
});
/**
 * Check a compiler observation and report per-use obligations.
 *
 * @param facts - Trusted extraction output.
 * @param selections - Constructors selected for specific inputs.
 * @param makeId - Index function for testing collisions.
 */
export function diagnose(facts, selections = approvedInputs, makeId = digest)
{
	const { declarations, constructor } = facts;
	const graph = indexFacts(declarations, makeId);
	const { components, obligations } = analyzeGraph(graph);
	const nodes = new Map(graph.nodes.map(n => [n.id, n]));
	const flags = new Map(obligations.map(n => [n.id, n.flags]));
	const uses = new Map(graph.bindings.flatMap(b => b.sites.map(s => [s.site, s])));
	for(const site of Object.keys(selections))
	{
		if(!uses.has(site) || uses.get(site).direction !== 'in')
			fail('selection', site, 'unknown input');
	}
	const checks = [];
	for(const binding of graph.bindings)
	{
		for(const site of binding.sites)
		{
			const node = nodes.get(site.id), required = flags.get(site.id);
			const selected = Object.hasOwn(selections, site.site) ? selections[site.site] : null;
			const problems = [];
			const issue = (code, path, detail) => problems.push({ code, path, detail });
			for(const f of required)
			{
				if(f === 'checked')
				{
					if(site.direction === 'out')
						continue;
					const loc = trace(nodes, site, n => n.flags.includes(f));
					if(loc !== site.site)
						issue('nested-checked', loc, 'nested checked input');
					else if(!selected || selected !== constructor.source.declaration
						|| !isDeepStrictEqual(constructor.target, node.key) || constructor.alias !== site.alias)
						issue('constructor', loc, 'missing or mismatched checked constructor');
				}
				else
					issue(f, trace(nodes, site, n => n.flags.includes(f)), 'forbidden ' + f);
			}
			if(selected && !node.flags.includes('checked'))
				issue('misplaced', site.site, 'unexpected checked constructor');
			const parents = [];
			const pending = [{ id: site.id, path: site.site }], seen = new Set([site.id]);
			for(const { id, path } of pending)
				for(const e of nodes.get(id).edges)
				{
					const edgePath = path + '.' + e.label;
					if(e.kind === 'parent')
					{
						if(e.choices.length !== 1)
							issue('parent', edgePath, 'parent choices ' + e.choices.join(', '));
						else
							parents.push({ path: edgePath, alias: e.choices[0], id: e.to });
					}
					if(!seen.has(e.to))
					{
						pending.push({ id: e.to, path: edgePath });
						seen.add(e.to);
					}
				}
			checks.push({ ...site, selected, required, parents, problems });
		}
	}
	const outcomes = declarations.map(({ path, error, ok }) => {
		const problems = error ? [{ code: 'compiler', path: error.includes(' - ') ? error.split(' - ')[0] : path, detail: error }]
			: checks.filter(c => c.site.startsWith(path + '.')).flatMap(c => c.problems);
		return { path, status: ok && !problems.length ? 'valid' : 'refused', problems };
	});
	return {
		schemaVersion: 1
		, scope: 'diagnostic'
		, ...graph
		, components
		, obligations
		, checks
		, outcomes
		, controls: facts.controls.map(c => ({ path: c.path, detail: c.error })) };
}

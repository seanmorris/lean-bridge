/**
 * Project only the selected, compiler-authorized part of the M2 graph.
 *
 * @file
 */
import { diagnose } from "../m2/diagnose.mjs";
import { fail, orderModel, ref } from "./common.mjs";

/**
 * Bind all reachable definitions, including those found only in type arguments.
 *
 * @param facts - Fresh, pinned Lean compiler output.
 * @param requested - Explicit export list. If omitted use all valid declarations.
 */
export function ordinaryModel(facts, requested)
{
	const graph = diagnose(facts);
	const outcomes = new Map(graph.outcomes.map(o => [o.path, o]));
	const selection = requested ?? graph.outcomes.filter(o => o.status === "valid").map(o => o.path);
	if(!selection.length || new Set(selection).size !== selection.length)
		fail("exports", "exports", "Empty or duplicated selection");
	const nodes = new Map(graph.nodes.map(n => [n.id, n]));
	const reachable = new Set();
	const sources = new Map(facts.declarations.map(r => [r.path, r.ok?.source]));
	const parents = [], definitions = [];
	const use = u => {
		reachable.add(u.id);
		return {
			site: u.site, type: ref(u.id), alias: u.alias, constructor: u.selected
			, arguments: u.arguments.map(a => ({ site: a.site, alias: a.alias, type: ref(a.id) }))
		};
	};
	const declarations = selection.map(name => {
		const outcome = outcomes.get(name);
		if(!outcome) fail("unknown-export", name, "Not present in compiler evidence");
		if(outcome.status !== "valid")
		{
			const p = outcome.problems[0];
			if(p.code === "parent")
			{
				const choices = p.detail.replace(/^parent choices /u, "");
				fail("ambiguous-parent", p.path, "Parent requires a unique binding", choices);
			}
			fail(p.code, p.path, p.detail);
		}
		const sites = graph.checks.filter(c => c.site.startsWith(name + "."));
		return {
			id: "lean:" + name, source: sources.get(name)
			, parameters: sites.filter(s => s.direction === "in").map(use)
			, result: use(sites.find(s => s.direction === "out"))
		};
	});
	for(const id of reachable)
	{
		const { key, constructors, edges, erased } = nodes.get(id);
		const links = edges.map(({ kind, label, projection, to, choices }) => {
			reachable.add(to);
			if(kind === "parent")
			{
				if(choices.length !== 1) fail("parent", projection, "No unique parent", choices.join(", "));
				parents.push({ site: projection, owner: ref(id), type: ref(to), alias: choices[0] });
			}
			return { kind, label, projection, to: ref(to) };
		});
		definitions.push({ id, key, constructors, erased, edges: links });
	}
	return orderModel({ definitions, declarations, parents });
}

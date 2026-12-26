/** @file Compare complete one-shot decisions against an independent graph traversal. */
import { paired } from "../shared/package-bench.mjs";
import { evaluate } from "./runtime.mjs";

/**
 * Reference for valid inputs only. Never used to authorize an operation.
 *
 * @param model Valid policy and assignments.
 * @param action Action identifier.
 */
export function reference(model, action)
{
	const { graph, rules } = model;
	const seen = new Set(graph.assigned);
	for(const role of seen)
		for(const { child, parent } of graph.links)
			if(child === role) seen.add(parent);
	const effective = [...seen].sort((a, b) => a - b);
	const matches = grant => effective.filter(role =>
		rules.some(r => r.role === role && r.action === action && r.grant === grant));
	const grants = matches(true), vetoes = matches(false);
	const kind = vetoes.length ? "vetoed" : grants.length ? "allowed" : "noGrant";
	return { verdict: { kind }, effective, grants, vetoes };
}

/** Traverse a cycle and explain a conflict with several contributing roles. */
export function createBenchmark()
{
	const links = Array.from({ length: 12 }, (_, child) => ({ child, parent: (child + 1) % 12 }));
	const model = {
		graph: { count: 12, assigned: [0], links }
		, rules: links.map(({ child: role }) => ({ role, action: role % 3, grant: role % 4 !== 0 }))
	};
	return paired(() => evaluate(model, 0).ok, () => reference(model, 0));
}

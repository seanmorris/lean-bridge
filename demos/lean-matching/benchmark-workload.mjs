/** @file Compare two searches that produce both a matching and a cover. */
import { paired } from "../shared/package-bench.mjs";
import { check, graph, solve } from "./runtime.mjs";
import { propose } from "./reference.mjs";

/** Build the same 12 by 12 fixture in the browser and the phase benchmark. */
export function benchmarkEdges()
{
	return Array.from({ length: 144 }, (_, i) => ({ left: Math.floor(i / 12), right: i % 12 })).filter(
		(e) => (e.left * 7 + e.right * 3) % 11 < 4,
	);
}

/** Allow different optimal assignments, but require a checked witness from both. */
export function createBenchmark()
{
	const edges = benchmarkEdges();
	const g = graph(edges);
	const lean = () => solve({ graph: g, initial: [] }).ok;
	const js = () => propose(edges);
	for(const { pairs, left, right } of [lean(), js()])
	{
		const result = check({ graph: g, pairs, left, right });
		if("error" in result)
		{
			g.dispose();
			throw Error(result.error);
		}
	}
	return paired(
		() => lean().pairs.length,
		() => js().pairs.length,
		() => g.dispose(),
	);
}

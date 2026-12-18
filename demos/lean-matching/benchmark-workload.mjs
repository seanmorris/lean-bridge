/** @file Match cardinalities against independent single-path DFS. */
import { paired } from "../shared/package-bench.mjs";
import { graph, solve } from "./runtime.mjs";
import { maximum } from "./reference.mjs";
/** Prepare equivalent timed inputs for both implementations. */
export function createBenchmark()
{
	const edges = Array.from({ length: 144 }, (_, i) => ({ left: Math.floor(i / 12), right: i % 12 })).filter(
		(e) => (e.left * 7 + e.right * 3) % 11 < 4,
	);
	const g = graph(edges);
	return paired(
		() => solve({ graph: g, initial: [] }).ok.pairs.length,
		() => maximum(edges),
		() => g.dispose(),
	);
}

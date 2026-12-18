/** @file Validate both the certificate and solver completeness on small graphs. */
import test from "node:test";
import assert from "node:assert/strict";
import { graph, solve } from "./runtime.mjs";
import { maximum } from "./reference.mjs";
test("all 3 by 3 graphs, manual starts and invalid endpoints", () => {
	for(let mask = 0; mask < 512; mask++)
{
		const edges = Array.from({ length: 9 }, (_, i) => ({ left: Math.floor(i / 3), right: i % 3 })).filter(
			(_, i) => (mask >> i) & 1,
		);
		const g = graph(edges);
		try
{
			for(const initial of [[], edges.slice(0, 1)])
{
				const a = solve({ graph: g, initial }).ok;
				assert.equal(a.pairs.length, maximum(edges));
				assert(edges.every((e) => a.left.includes(e.left) || a.right.includes(e.right)));
}
			assert(!solve({ graph: g, initial: [{ left: 5, right: 1 }] }).ok);
} finally
{
			g.dispose();
}
}
});

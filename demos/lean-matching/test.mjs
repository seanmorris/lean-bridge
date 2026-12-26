/** @file Validate both the certificate and solver completeness on small graphs. */
import test from "node:test";
import assert from "node:assert/strict";
import { check, graph, solve } from "./runtime.mjs";
import { propose } from "./reference.mjs";
test("all 3 by 3 graphs, manual starts and invalid endpoints", () => {
	for(let mask = 0; mask < 512; mask++)
{
		const edges = Array.from({ length: 9 }, (_, i) => ({ left: Math.floor(i / 3), right: i % 3 })).filter(
			(_, i) => (mask >> i) & 1,
		);
		const g = graph(edges);
		try
{
			const proposal = propose(edges);
			assert.deepEqual(check({ graph: g, ...proposal }), { ok: proposal.pairs });
			for(const initial of [[], edges.slice(0, 1)])
{
				const a = solve({ graph: g, initial }).ok;
				assert.equal(a.pairs.length, proposal.pairs.length);
				assert(edges.every((e) => a.left.includes(e.left) || a.right.includes(e.right)));
				assert.deepEqual(check({ graph: g, pairs: a.pairs, left: a.left, right: a.right }), { ok: a.pairs });
}
			assert(!solve({ graph: g, initial: [{ left: 5, right: 1 }] }).ok);
} finally
{
			g.dispose();
}
}
});

test("an untrusted assignment cannot overwrite the graph or poison a retry", () => {
	const a = { left: 0, right: 0 }, b = { left: 1, right: 1 };
	const c = { left: 0, right: 1 };
	const g = graph([a, b, c, c]);
	const submit = (pairs, left = [0, 1], right = []) => check({ graph: g, pairs, left, right });
	try
	{
		assert.match(submit([a, { left: 1, right: 0 }]).error, /not an edge/u);
		assert.match(submit([{ left: 0xffffffff, right: 1 }]).error, /not an edge/u);
		for(const pairs of [[a, a], [a, c], [b, c]])
			assert.match(submit(pairs).error, /same endpoint/u);
		assert.match(submit([a, b], [0], [0]).error, /misses an edge/u);
		assert.match(submit([a, b], [0, 0]).error, /misses an edge/u);
		assert.match(submit([a]).error, /size differ/u);
		assert.match(submit([a, b], [0, 1], [0]).error, /size differ/u);
		assert.throws(() => submit([{ left: -1, right: 1 }]));
		assert.deepEqual(submit([b, a], [0], [1]), { ok: [b, a] });
		assert.equal(solve({ graph: g, initial: [] }).ok.pairs.length, 2);
	} finally
	{
		g.dispose();
	}
	assert.throws(() => submit([a, b]));
});

test("the same proposal is rejected on a different graph", () => {
	const g = graph([]);
	try
	{
		const proposal = propose([{ left: 5, right: 2 }]);
		assert.match(check({ graph: g, ...proposal }).error, /not an edge/u);
		assert.deepEqual(check({ graph: g, ...propose([]) }), { ok: [] });
	} finally
	{
		g.dispose();
	}
});

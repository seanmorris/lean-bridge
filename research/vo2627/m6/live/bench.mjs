/**
 * Installed M5 copy vs M6 snapshot and sparse or broad navigation.
 * Preserve every observation. Counters are sampled outside the timer.
 *
 * @file
 */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { tree } from "@vo/probe";
import { createViews } from "@vo/live-probe";

const batch = Number(process.argv[2]);
assert.ok(batch === 1 || batch === 2);
const xs = Array.from({ length: 128 }, (_, i) => ({ kind: "leaf", n: BigInt(i + 1) }));
const input = { kind: "children", xs };
const first = performance.now();
const s = await createViews();
const setupMs = performance.now() - first;
const residentBefore = process.memoryUsage.rss();
const indices = xs.map((_, i) => i);
const trial = async(mode, positions) => {
	const before = await s.stats();
	const values = [];
	const start = performance.now();
	if(mode === "copy")
	{
		const root = tree(input);
		for(const i of positions) values.push(root.xs[i]);
	}
	else
	{
		const root = await s.tree(input);
		try
		{
			if(mode === "snapshot")
			{
				const copy = await root.snapshot();
				for(const i of positions) values.push(copy.xs[i]);
			}
			else
			{
				for(const i of positions)
				{
					const child = await root.child(i);
					values.push(await child.snapshot());
					await child.close();
				}
			}
		}
		finally
		{
			await root.close();
		}
	}
	const ms = performance.now() - start;
	assert.deepEqual(values, positions.map(i => xs[i]));
	const after = await s.stats();
	assert.equal(after.live + after.owners + after.allocations, 0);
	const snapshots = after.snapshots - before.snapshots;
	assert.equal(snapshots, mode === "copy" ? 0 : mode === "snapshot" ? 1 : positions.length);
	return { mode, ms, snapshots, live: after.live };
};
const modes = ["copy", "snapshot", "children"];
const samples = [], warmup = [];
try
{
	for(const mode of modes) warmup.push(await trial(mode, indices));
	for(let round = 0; round < 10; ++round)
	{
		for(const positions of [[97], indices])
		{
			const order = modes.slice();
			if((round + batch) % 2) order.reverse();
			if(round % 3 === 1) order.push(order.shift());
			if(round % 3 === 2) order.unshift(order.pop());
			const times = [];
			for(const mode of order) times.push(await trial(mode, positions));
			samples.push({ round, reads: positions.length, times });
		}
	}
}
finally
{
	await s.close();
}
const residentAfter = process.memoryUsage.rss();
console.log(JSON.stringify({ batch, setupMs, residentBefore, residentAfter, warmup, samples }, null, 2));

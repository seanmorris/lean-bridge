/** @file Paired Node measurements in one offline consumer with the two installed packages. */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { yamlViews } from "./api.mjs";

const start = performance.now();
const { parse } = await import("@lean-bridge/yaml");
const copiedReady = performance.now();
const { default: api } = await import("@lean-bridge/yaml-views");
const views = yamlViews(api);
const viewsReady = performance.now();
const size = 128, rounds = 31;
const input = "items: [" + Array.from({ length: size }, (_, i) => i).join(", ") + "]\n";
const values = () => parse(input).ok[0].pairs[0][1].items;
const copy = () => values()[size - 1].n;
const select = () => {
	const result = views.parse(input);
	try
	{ return result.unwrap().at(0).get("items").at(size - 1).snapshot().n; }
	finally
	{ result.dispose(); }
};
const root = views.parse(input);
const items = root.unwrap().at(0).get("items");
const last = items.at(size - 1);
const update = () => {
	const edited = items.withIndex(0, last);
	try
	{ return edited.at(0).snapshot().n; }
	finally
	{ edited.dispose(); }
};
const workloads = {
	copyAndSelect: copy, viewAndSelect: select
	, snapshotLeaf: () => last.snapshot().n
	, snapshotArray: () => items.snapshot().items[size - 1].n
	, passBackAndEdit: update
};
const samples = Object.fromEntries(Object.keys(workloads).map(key => [key, []]));
const run = (i, warmup) => {
	const entries = Object.entries(workloads);
	if(i % 2) entries.reverse();
	for(const [name, operation] of entries)
	{
		const before = performance.now();
		const actual = operation();
		const ms = performance.now() - before;
		assert.equal(actual, BigInt(size - 1));
		if(!warmup) samples[name].push(ms);
	}
};
const heap = () => {
	globalThis.gc?.();
	return process.memoryUsage().heapUsed;
};
try
{
	assert.deepEqual(items.snapshot().items, values());
	for(let i = 0; i < 8; i++) run(i, true);
	const before = heap();
	for(let i = 0; i < rounds; i++) run(i, false);
	const after = heap();
	assert.equal(items.at(0).snapshot().n, 0n);
	const medianMs = Object.fromEntries(Object.entries(samples)
		.map(([key, times]) => [key, times.toSorted((a, b) => a - b)[Math.floor(rounds / 2)]]));
	console.log(JSON.stringify({
		node: process.version, size, rounds
		, initializationMs: { copyAndRuntime: copiedReady - start, addViews: viewsReady - copiedReady }
		, medianMs, samplesMs: samples
		, heapDeltaBytes: globalThis.gc ? after - before : null
		, budget: null
	}));
}
finally
{
	root.dispose();
	assert.equal(api.close(), true);
}

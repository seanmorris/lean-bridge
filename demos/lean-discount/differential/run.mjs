/** @file Run in the consumer's test environment with the reference installed for development. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { defaultSeed, orders, replay, search } from "./compare.mjs";
import { allocate } from "./host.mjs";

const [mode = "check", path = "mismatch.json"] = process.argv.slice(2);
const start = performance.now();
const { allocateDiscount } = await import("@lean-gallery/discount");
const importMs = performance.now() - start;
if(mode === "replay")
{
	const record = JSON.parse(readFileSync(path, "utf8"));
	replay(allocateDiscount, record);
	console.log("Reproduced case", record.index, "from seed", record.seed);
}
else if(mode === "bench")
{
	const [order] = orders(defaultSeed, 1);
	const begin = performance.now();
	const first = allocateDiscount(order);
	const firstCallMs = performance.now() - begin;
	assert.deepEqual(first, allocate(order));
	const host = [], lean = [];
	const calls = 100;
	const sample = (fn, times) => {
		let result;
		const before = performance.now();
		for(let i = 0; i < calls; i++) result = fn(order);
		times.push((performance.now() - before) * 1000 / calls);
		assert.deepEqual(result, first);
	};
	for(let i = 0; i < 32; i++)
	{
		if(i % 2) sample(allocate, host);
		sample(allocateDiscount, lean);
		if(!(i % 2)) sample(allocate, host);
	}
	const median = times => times.slice(1).sort((a, b) => a - b)[15];
	console.log({ lines: order.items.length, importMs, firstCallMs, hostUs: median(host), referenceUs: median(lean) });
}
else
{
	if(mode !== "check" && mode !== "inject") throw Error("Expected check, inject, replay, or bench");
	const seed = Number(process.env.ORDER_SEED ?? defaultSeed);
	const count = 512;
	const failure = search(allocateDiscount, { seed, count, inject: mode === "inject" });
	if(failure)
	{
		writeFileSync(path, JSON.stringify(failure, null, 2) + "\n", { flag: "wx" });
		console.error("Mismatch at case", failure.index, "seed", seed, "saved to", path);
		process.exitCode = 1;
	}
	else console.log(count, "allocations agreed for seed", seed);
}

/** @file Exercise the actual bundled npm exports, including boundary cells. */
import test from "node:test";
import assert from "node:assert/strict";
import { step, EIO_Life_step } from "./runtime.mjs";
import { reference } from "./reference.mjs";
import { height, patterns, seed, width } from "./scenario.mjs";
import { createBenchmark } from "./benchmark-workload.mjs";

test("all 512 neighborhoods, including every edge and corner", () => {
	for(let mask = 0; mask < 512; mask++)
	{
		const board = Uint8Array.from({ length: 9 }, (_, i) => (mask >> i) & 1);
		const original = board.slice();
		const next = step(3, 3, board);
		assert.deepEqual(next, reference(3, 3, original));
		assert.deepEqual(board, original);
	}
});

test("narrow and rectangular boards do not wrap or update in place", () => {
	for(const [w, h] of [[1, 1], [1, 5], [6, 1], [2, 3], [7, 4]])
	{
		const cells = Uint8Array.from({ length: w * h }, (_, i) => Number(i % 3 !== 0));
		assert.deepEqual(step(w, h, cells), reference(w, h, cells));
	}
});

test("the package rejects empty, incorrectly sized, and nonbinary boards", () => {
	for(const [w, h, values] of [[0, 1, []], [1, 0, []], [2, 1, [1]], [1, 1, [0, 1]], [1, 2, [1, 2]]])
		assert.throws(() => step(w, h, Uint8Array.from(values)), EIO_Life_step);
});

test("the presets follow their expected cycles and the glider moves southeast", () => {
	for(const name of Object.keys(patterns))
	{
		const initial = seed(name, step);
		let board = initial;
		const period = { pulsars: 3, blinker: 2, block: 1 }[name];
		for(let tick = 1; tick <= (period ?? 4); tick++)
		{
			const next = step(width, height, board);
			assert.deepEqual(next, reference(width, height, board));
			if(period && tick < period) assert.notDeepEqual(next, initial);
			board = next;
		}
		if(period) assert.deepEqual(board, initial);
		if(name === "glider")
			assert.deepEqual(board, initial.map((_, i) => initial[i - width - 1] ?? 0));
	}
});

test("after 30 generations the gun repeats with one separate glider", () => {
	const gun = seed("gun", step);
	let board = gun;
	for(let i = 0; i < 30; i++) board = step(width, height, board);
	const glider = board.map((value, i) => value - gun[i]);
	assert.equal(glider.reduce((sum, value) => sum + value, 0), 5);
	let moved = glider;
	for(let i = 0; i < 4; i++) moved = step(width, height, moved);
	assert.deepEqual(moved, glider.map((_, i) => glider[i - width - 1] ?? 0));
});

test("the benchmark checks paired outputs in both orders", () => {
	const benchmark = createBenchmark();
	for(const i of [0, 1]) assert.ok(benchmark.sample(i).leanMs > 0);
	benchmark.dispose();
});

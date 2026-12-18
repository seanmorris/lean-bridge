/** @file Compare the circular storage to an unwrapped history. */
import test from "node:test";
import assert from "node:assert/strict";
import { create, push, edit, read } from "./runtime.mjs";
test("wrap, branch, zero capacity and resize", () => {
	let n = 3
		,b = create(n)
		,history = []
		,seed = 123;
	for(let i = 0; i < 300; i++)
{
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
		let next;
		if(seed % 5 === 0)
{
			const skip = seed % 4;
			n = (seed >>> 8) % 13;
			next = edit(b.state, skip, n);
			history = history.slice(skip, skip + n);
} else
{
			next = push(b.state, "λ" + i);
			history = ["λ" + i, ...history].slice(0, n);
}
		b.state.dispose();
		b = next;
		assert.equal(b.size, history.length);
		history.forEach((v, j) => assert.equal(read(b.state, j).value, v));
		assert.equal(read(b.state, b.size).tag, "none");
}
	b.state.dispose();
	assert.throws(() => read(b.state, 0));
});

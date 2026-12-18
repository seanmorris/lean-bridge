/** @file Check ties, reverse rays, near misses, bounds and iterator cleanup. */
import { trace } from "./runtime.mjs";
import { ray } from "./reference.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("exact axis events match independently stepped rays", () => {
	let seed = 7;
	for(let i = 0; i < 128; i++)
{
		const p = Array.from({ length: 6 }, () => (seed = Math.imul(seed, 1664525) + 1013904223) >>> 27);
		if(i % 2 === 0) p[1] = p[4];
		if(i % 3 === 0)
{
			p[0] = p[2];
			p[3] = p[5];
}
		if(p.slice(0, 3).every((x, j) => x === p[j + 3])) continue;
		assert.deepEqual([...trace(...p)], ray(...p));
}
	assert.throws(() => trace(1, 1, 1, 1, 1, 1));
	assert.throws(() => trace(-1, 0, 0, 1, 1, 1));
	const it = trace(0, 0, 0, 255, 255, 255);
	it.next();
	it.return();
	assert(it.next().done);
});

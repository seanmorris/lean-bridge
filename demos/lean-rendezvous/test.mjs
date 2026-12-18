/** @file Verify actual PNG files and deterministic minimal remapping. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { library, place } from "./runtime.mjs";
import { winners, mix } from "./reference.mjs";
test("1024 distinct PNGs", () => {
	const pack = readFileSync(new URL("./images.bin", import.meta.url))
		,seen = new Set();
	let offset = 4100 + pack.readUInt32BE(0);
	for(let i = 1; i <= 1024; i++)
{
		const length = pack.readUInt32BE(4 * i)
			,png = pack.subarray(offset, offset + length);
		assert.equal(png.readUInt32BE(0), 0x89504e47);
		assert.equal(png.readUInt32BE(16), 32);
		assert.equal(png.readUInt32BE(20), 32);
		seen.add(png.toString("base64"));
		offset += length;
}
	assert.equal(offset, pack.length);
	assert.equal(seen.size, 1024);
});
test("drive sets, permutations, additions and disposal", () => {
	const keys = Array.from({ length: 1024 }, (_, i) => mix(i))
		,lib = library(keys);
	const run = ([first, ...others]) => place({ library: lib, first, others }).map((x) => x.owner);
	let prev;
	for(let n = 1; n < 11; n++)
{
		const drives = Array.from({ length: n }, (_, i) => mix(i + 11));
		const owners = run(drives);
		assert.deepEqual(owners, winners(keys, drives));
		if(prev) assert(owners.every((x, i) => x === prev[i] || x === drives.at(-1)));
		assert.deepEqual(run(drives.reverse()), owners);
		prev = owners;
}
	assert.throws(() => run([-1]));
	lib.dispose();
	assert.throws(() => run([1]));
});

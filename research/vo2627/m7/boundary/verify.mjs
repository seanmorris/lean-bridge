/**
 * Check recorded boundary evidence against the claims the report makes. No
 * package, compiler or toolchain is used.
 *
 * The one optional argument is a directory that holds ordinary/ and
 * reviewed/, each with boundary.json and pressure.json. It defaults to the
 * evidence beside this file.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, "evidence"));
const read = path => JSON.parse(readFileSync(path));
const reference = read(join(import.meta.dirname, "../../../vo2662/evidence/transport.json"));
const steps = mode => {
	const found = new Set(reference.measurements.filter(row => row.cap === 128 && row.mode === mode).map(row => row.maxNesting));
	assert.equal(found.size, 1);
	return [...found][0];
};
const by = rows => Object.fromEntries(rows.map(row => [row.operation, row]));
const routes = ["ordinary", "reviewed"].map(route => {
	const boundary = read(join(root, route, "boundary.json"));
	const pressure = read(join(root, route, "pressure.json"));
	assert.equal(boundary.route, route);
	assert.equal(pressure.route, route);
	return { boundary, pressure };
});

// The two authoring routes give the same observations.
const [ordinary, reviewed] = routes.map(({ boundary }) => ({ c: boundary.c, js: boundary.js }));
assert.deepEqual(ordinary, reviewed);
assert.notEqual(routes[0].boundary.signature, undefined);
assert.equal(routes[0].boundary.signature, routes[1].boundary.signature);

for(const { boundary, pressure } of routes)
{
	const { c, js } = boundary;
	// The limits the installed package declares are the unchanged ones.
	assert.deepEqual(js.declared, { depth: 128, nodes: 262144, bytes: 16777216 });

	// Depth. The deepest accepted value reaches no further than level 128, one
	// more step would, and the JavaScript validator refuses that step, a value of
	// 100,000 steps and a value that contains itself without starting the runner.
	assert.equal(js.depth.length, 12);
	const cDepth = by(c.depth);
	for(const row of js.depth)
	{
		assert.ok(row.deepest <= 128 && row.excess.deepest > 128);
		for(const refused of [row.excess, row.far, row.cycle]) assert.equal(refused.runnerStarts, 0);
		// A result frame is its argument frame without the 72-byte request header.
		assert.equal(row.frameBytes.in - row.frameBytes.out, 72);
		const native = cDepth[row.operation];
		assert.equal(native.largest, row.largest);
		// In C, the first excess and a far excess are over budget, a cycle is
		// invalid, and failing any one allocation is reported as such.
		assert.deepEqual([native.excessStatus, native.farStatus, native.cycleStatus, native.failedRequestStatus], [2, 2, 1, 3]);
		assert.equal(native.requests, native.live);
	}
	// The installed shapes end in a leaf that holds a number, one level below
	// the empty leaf of the reference shapes. That costs one step where the
	// reference count used the last level.
	const depth = by(js.depth);
	const paired = [["tree", "direct", 2], ["outline", "preserved", 3], ["nested", "wrappedPairs", 4]];
	for(const [operation, mode, levels] of paired)
	{
		assert.equal(steps(mode), Math.floor(128 / levels));
		assert.equal(depth[operation].largest, Math.floor(127 / levels));
		assert.equal(depth[operation].deepest, levels * depth[operation].largest + 1);
	}
	assert.deepEqual(paired.map(([operation, mode]) => [steps(mode), depth[operation].largest]), [[64, 63], [42, 42], [32, 31]]);

	// Width. An operation that returns its argument copies it while twice its
	// visits fit in 262,144. The runner refuses the next size with status 2 and
	// no signal. The validator alone refuses only past 262,144 visits.
	assert.equal(js.width.length, 4);
	const cWidth = by(c.width);
	for(const row of js.width)
	{
		assert.ok(2 * row.visits <= 262144 && 2 * row.excess.visits > 262144);
		assert.deepEqual(row.excess.runner, { status: 2, signal: null });
		assert.equal(row.excess.runnerStarts, 1);
		assert.ok(row.refusedBeforeRunner.visits > 262144 && row.refusedBeforeRunner.from > row.largest + 1);
		assert.equal(cWidth[row.operation].largest, row.largest);
		assert.equal(cWidth[row.operation].excessStatus, 2);
	}

	// Bytes. The budget counts UTF-8 bytes, and one echoed text gets half of
	// 16 MiB less 72 bytes.
	const [narrow, wide, number] = js.bytes;
	assert.equal(narrow.utf8Bytes, 16777216 / 2 - 72);
	assert.equal(wide.utf8Bytes, narrow.utf8Bytes);
	assert.equal(wide.largest * 2, narrow.largest);
	for(const row of [narrow, wide]) assert.deepEqual(row.excess, { runnerStarts: 1, runner: { status: 2, signal: null } });
	assert.equal(narrow.refusedBeforeRunner.from + 72 + 4, 16777216 + 1);
	assert.equal(c.bytes[0].largest, narrow.largest);
	assert.equal(c.bytes[0].excessStatus, 2);
	assert.deepEqual([number.accepted, number.refused, number.excess.runnerStarts], [4096, 4194305, 0]);
	assert.deepEqual([c.bytes[1].accepted, c.bytes[1].refused, c.bytes[1].refusedStatus], [4096, 4194305, 2]);

	// Growth. The one growing operation doubles a number and nothing recursive.
	assert.deepEqual(js.growth.map(row => [row.operation, row.limbs, row.resultLimbs]), [["resultOnly", 4096, 8192]]);
	assert.ok(js.growth[0].frameBytes.out > js.growth[0].frameBytes.in);
	assert.deepEqual(c.growth.map(row => [row.operation, row.limbs, row.resultLimbs]), [["resultOnly", 4096, 8192]]);
	assert.equal(c.live, 0);

	// Stack. In C a conversion at the limit stays under 16 KiB, grows by the
	// same amount per step, and releasing a result does not grow with depth.
	const stack = pressure.c.stack;
	const at = (operation, count) => stack.find(row => row.operation === operation && row.steps === count);
	for(const row of c.depth)
	{
		const deepest = at(row.operation, row.largest);
		assert.equal(deepest.status, 0);
		assert.ok(deepest.stackBytes.call < 16384 && deepest.stackBytes.clear < 1024);
	}
	const perStep = (at("tree", 63).stackBytes.call - at("tree", 0).stackBytes.call) / 63;
	for(const count of [16, 32]) assert.equal(at("tree", count).stackBytes.call, at("tree", 0).stackBytes.call + count * perStep);
	// A refusal uses the same stack however far over the limit the value is.
	assert.deepEqual([at("tree", 64).status, at("tree", 100000).status], [2, 2]);
	assert.equal(at("tree", 64).stackBytes.call, at("tree", 100000).stackBytes.call);
	// The Node runner copies every deepest value with a 64 KiB stack limit.
	for(const row of pressure.js.stack) assert.ok(row.copiedAtKiB.includes(64));
	assert.equal(pressure.js.stack.length, 8);
}
console.log("M7 boundary evidence agrees across both routes, both hosts and the reference shapes");

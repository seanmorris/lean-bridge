/** @file Exercise the same portable dictionary cases as Check.lean. */
import assert from "node:assert/strict";
import test from "node:test";
import { fromEntries, toEntries } from "./host.mjs";

const identity = value => value;

test("host keys round-trip in Lean scalar order without normalization or inherited properties", () => {
	const pairs = [["01", 9], ["__proto__", 7], ["e\u0301", 4], ["é", 5], ["\ue000", 8], ["😀", 42]];
	const object = fromEntries(pairs.toReversed(), identity);
	assert.equal(Object.getPrototypeOf(object), null);
	assert.equal(object.__proto__, 7);
	assert.deepEqual(toEntries(object, identity), pairs);
	assert.deepEqual(toEntries({ "2": 1, "10": 2 }, identity), [["10", 2], ["2", 1]]);
	const precise = 2n ** 180n;
	assert.equal(fromEntries([["constructor", precise]], identity).constructor, precise);
});

test("host conversion rejects malformed dictionaries before invoking user code", () => {
	const fail = () => assert.fail("unexpected callback");
	const hostile = Object.defineProperty({}, "x", { enumerable: true, get: fail });
	for(const bad of [hostile, { [Symbol()]: 1 }, [], new Map(), { ["\ud800"]: 0 }])
		assert.throws(() => toEntries(bad, fail), TypeError);
	for(const bad of [[[1, 2]], [[[], 2]], [["a", 1], ["a", 2]], [[null]], Array(1), [["\ud800", 2]]])
		assert.throws(() => fromEntries(bad, fail), TypeError);
	const entry = Object.defineProperty(["ok", 1], 0, { get: fail });
	assert.throws(() => fromEntries([entry], fail), TypeError);
});

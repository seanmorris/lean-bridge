/** @file Run a real Lean-generated ordinary and reviewed adapter across the JavaScript boundary. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fromEntries, toEntries } from "./host.mjs";

test("ordinary and reviewed projections agree on canonical keys and large integers", () => {
	const dictionary = { ["__proto__"]: 4n, constructor: 5n, "😀": 8n, "\ue000": 7n, value: 2n ** 180n };
	const encode = value => String(value);
	const input = JSON.stringify(toEntries(dictionary, encode).toReversed()) + "\n";
	const result = execFileSync("lean", ["--run", "Generated.lean"], { input, encoding: "utf8" });
	const pairs = JSON.parse(result);
	const decoded = fromEntries(pairs, BigInt);
	assert.equal(Object.getPrototypeOf(decoded), null);
	assert.equal(decoded.__proto__, 4n);
	assert.equal(decoded.constructor, 5n);
	assert.equal(decoded.value, 2n ** 180n + 1n);
	assert.deepEqual(pairs, toEntries({ ...dictionary, value: decoded.value }, encode));
});

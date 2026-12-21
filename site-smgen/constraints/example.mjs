/** @file Exercise the installed package before bundling the interactive guide. */
import assert from "node:assert/strict";
import { width, remaining, sumThree, post, allocated } from "@lean-gallery/constraints";

for(const [run, valid, invalid, expected] of [
	[width, { lo: 3n, hi: 10n }, { lo: 10n, hi: 3n }, 7n]
	, [remaining, { used: 100n }, { used: 101n }, 0n]
	, [sumThree, { items: [1n, 2n, 3n] }, { items: [1n, 2n] }, 6n]
	, [post, { debits: [100n], credits: [60n, 40n] }, { debits: [100n], credits: [60n, 39n] }, 100n]
	, [allocated, { budget: 10n, shares: [5n, 5n] }, { budget: 10n, shares: [5n, 6n] }, 10n]
]){
	assert.throws(() => run(invalid), /failed \(5\)/);
	assert.equal(run(valid), expected);
}

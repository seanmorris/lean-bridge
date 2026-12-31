/**
 * Fresh Node consumer. Each accepted input is valid on the original carrier.
 * The extra branch or payload is produced by Lean after admission.
 *
 * @file
 */
import assert from "node:assert/strict";
import { nested, outline, standard, tree } from "./index.mjs";

const leaf = { kind: "leaf", n: 0n };
const tip = { kind: "tip", n: 0n };
const branch = v => ({ kind: "branch", children: { pairs: [["child", v]] } });
const node = v => ({ kind: "node", children: { items: [v] } });
const children = v => ({ kind: "children", xs: [v] });
let rejected = 0;
const refuse = call => {
	assert.throws(call, /Lean rejected/u);
	++rejected;
	assert.deepEqual(outline(tip), node(tip));
};
for(const [call, wrap, value, count] of [
	[tree, children, leaf, 63]
	, [outline, node, tip, 42]
	, [nested, branch, leaf, 31]
]){
	const last = Array.from({ length: count - 1 }).reduce(wrap, value);
	const full = wrap(last);
	assert.deepEqual(call(last), full);
	refuse(() => call(full));
	assert.deepEqual(call(last), full);
}
const wide = tree({ kind: "leaf", n: 131070n });
assert.equal(wide.xs.length, 131070);
assert.deepEqual(wide.xs.at(-1), leaf);
refuse(() => tree({ kind: "leaf", n: 131071n }));
const text = standard({ item: "16777064" });
assert.equal(text.item.length, 16777064);
assert.ok(/^x+$/u.test(text.item));
refuse(() => standard({ item: "16777065" }));
console.log(JSON.stringify({ host: "js", rejected, tree: 63, outline: 42, nested: 31, width: wide.xs.length, bytes: text.item.length }));

/**
 * Exercise only the installed public surface.
 *
 * @file
 */
import assert from "node:assert/strict";
import { badEntries, badNested, dictionary, entries, entryTrees, fromObject
	, hashTrees, nested, nestedTrees } from "@vo/probe";

let checks = 0, rejected = 0, traps = 0;
const equal = (actual, expected) => {
	assert.deepEqual(actual, expected);
	++checks;
};
const refuse = (fn, diagnostic = TypeError) => {
	assert.throws(fn, diagnostic);
	++checks;
	++rejected;
	equal(hashTrees({ pairs: [] }).entries, []);
};
const keys = ["", "\0", "10", "2", "__proto__", "constructor", "e\u0301", "toString", "\u00e9", "\ue000", "\ufeff", "\u{10000}"];
const leaf = i => ({ kind: "leaf", n: 2n ** 4096n + BigInt(i) });
const value = i => ({ kind: "children", xs: [leaf(i)] });
const pairs = keys.map((key, i) => [key, value(i)]);
const input = { pairs: pairs.toReversed() };
const duplicate = { pairs: [...input.pairs, input.pairs[0]] };
const branch = children => ({ kind: "branch", children: { pairs: children } });
const inner = keys.map((key, i) => [key, leaf(i)]);
const tree = branch([["", branch(inner.toReversed())]]);
for(const op of [hashTrees, entryTrees])
{
	const out = op(input);
	equal(out.entries, pairs);
	equal(Object.getPrototypeOf(out.object), null);
	equal(out.lookup("missing"), { found: false });
	for(const [key, item] of pairs)
	{
		equal(out.lookup(key), { found: true, value: item });
		equal(out.object[key] !== item, true);
		equal(out.object[key].xs !== item.xs, true);
	}
	equal(fromObject(out.object).entries, pairs);
	equal(op({ pairs: [] }).entries, []);
	refuse(() => op(duplicate), /Lean rejected/);
	refuse(() => op({ pairs: [["", leaf(2)], ["", leaf(3)]] }), /Lean rejected/);
	refuse(() => op({ pairs: [["\ud800", leaf(1)]] }));
	refuse(() => op({ pairs: [["x", { kind: "leaf", n: -1n }]] }));
	refuse(() => op(pairs));
}
refuse(() => badEntries(input), /Lean rejected/);
refuse(() => badNested(tree), /Lean rejected/);
const projected = nestedTrees(tree);
equal(projected.children.lookup("").value.children.entries, inner);
equal(projected.children.lookup("missing"), { found: false });
const invalid = branch([["", branch([...inner, ["2", leaf(0)]])]]);
refuse(() => nestedTrees(invalid), /Lean rejected/);
equal(nested(invalid), invalid);
equal(entries(duplicate), duplicate);
equal(input.pairs, pairs.toReversed());
equal(nestedTrees(branch([])).children.entries, []);
const cycle = branch([]);
cycle.children.pairs.push(["x", cycle]);
refuse(() => nestedTrees(cycle));
refuse(() => nestedTrees(branch([["x", branch([["\udc00", leaf(2)]])]])));

const present = dictionary([["n", null], ["u", undefined], ["none", { tag: "none" }]]);
equal(present.lookup("n"), { found: true, value: null });
equal(present.lookup("u"), { found: true, value: undefined });
equal(present.lookup("none"), { found: true, value: { tag: "none" } });
equal(present.lookup("absent"), { found: false });
refuse(() => present.lookup("\ud800"));
refuse(() => dictionary([["x", 1], ["x", 2]]));
const trap = () => {
	++traps;
	throw new Error("untrusted code ran");
};
const accessor = (object, key) => Object.defineProperty(object, key, { enumerable: true, get: trap });
const proxy = new Proxy([], { get: trap, ownKeys: trap, getPrototypeOf: trap });
const invalidObjects = [proxy
	, accessor({}, "x")
	, Object.create({ x: 1 })
	, { [Symbol()]: 2 }
	, Object.defineProperty({}, "x", { value: 2 }), { ["\udfff"]: 1 }];
for(const bad of invalidObjects)
	refuse(() => fromObject(bad));
const invalidPairs = [proxy
	, Array(1)
	, [proxy]
	, accessor([], "0")
	, [accessor(["a", leaf(1)], "0")]
	, [accessor(["a", leaf(1)], "1")], [[0, 1]], [["x"]], [["\ud800", null]]];
for(const bad of invalidPairs)
{
	refuse(() => dictionary(bad));
	refuse(() => entryTrees({ pairs: bad }));
}
refuse(() => entryTrees({ pairs: [["safe", accessor({ kind: "leaf" }, "n")]] }));
refuse(() => nestedTrees(accessor({ kind: "branch" }, "children")));
refuse(() => entryTrees({ pairs: [["a", proxy]] }));
equal(traps, 0);
console.log(JSON.stringify({ host: "js", checks, rejected, traps }));

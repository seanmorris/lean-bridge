/** @file Run beside the companion adapter in a source-free install of the owned package. */
import assert from "node:assert/strict";
import api from "@lean-bridge/yaml-views";
import { yamlViews } from "./api.mjs";

const views = yamlViews(api);
const root = views.parse("tasks: [lint, test]\nretries: 9007199254740993\nother: 7\n");
const doc = root.unwrap().at(0);
const tasks = doc.get("tasks");
// More reads than the resource registry has slots must keep a single lease.
for(let i = 0; i < 5000; i++) assert.equal(root.unwrap().at(0).get("tasks"), tasks);
assert.equal(tasks.kind, "seq");
assert.equal(tasks.size, 2);
assert.deepEqual(tasks.at(1).snapshot(), { kind: "str", s: "test" });
assert.equal(tasks.at(2), undefined);
assert.equal(tasks.at(1), tasks.at(1));
assert.equal(doc.keyAt(0), doc.keyAt(0));
assert.notEqual(doc.at(0), doc.keyAt(0));
assert.throws(() => tasks.get("tasks"), /Expected a mapping/u);
assert.throws(() => tasks.at(-1), RangeError);
assert.equal(doc.get("missing"), undefined);
assert.deepEqual([...doc.entries()].map(([key]) => key.snapshot().s), ["tasks", "retries", "other"]);
const retained = tasks.retain();
const replacement = doc.get("other");
const retries = doc.get("retries");
retries.snapshot().n = 0n;
assert.equal(retries.snapshot().n, 9007199254740993n);
const edited = doc.withKey("retries", replacement);
assert.equal(edited.get("retries").snapshot().n, 7n);
assert.equal(doc.get("retries").snapshot().n, 9007199254740993n);
const changed = tasks.withIndex(1, replacement);
assert.deepEqual(changed.at(1).snapshot(), { kind: "int", n: 7n });
assert.throws(() => tasks.withIndex(2, replacement), /bounds/u);
assert.throws(() => doc.withKey("foreign", {}), /runtime/u);
const foreign = yamlViews(api).parse("123");
assert.throws(() => doc.withKey("foreign", foreign.unwrap().at(0)), /runtime/u);
foreign.dispose();
assert.equal(root.dispose(), true);
assert.equal(root.dispose(), false);
assert.throws(() => root.unwrap(), ReferenceError);
assert.throws(() => tasks.size, ReferenceError);
assert.throws(() => tasks.kind, ReferenceError);
assert.throws(() => retries.snapshot(), ReferenceError);
assert.throws(() => doc.get("tasks"), ReferenceError);
assert.throws(() => doc.get("missing"), ReferenceError);
assert.throws(() => tasks.at(1), ReferenceError);
assert.throws(() => edited.withKey("expired", replacement), ReferenceError);
assert.equal(edited.get("retries").snapshot().n, 7n);
const copy = retained.snapshot();
copy.items[0].s = "detached";
assert.equal(retained.at(0).snapshot().s, "lint");
for(const view of [retained, edited, changed]) assert.equal(view.dispose(), true);
for(const [input, failure] of [
	["a: 1\na: 2\n", /Duplicate/u]
	, ["? [a, b]\n: value\n", /scalar/u]
	, ["a: 1\na: 2\n? [b]\n: 3\n", /scalar/u]
]){
	const parsed = views.parse(input);
	const mapping = parsed.unwrap().at(0);
	assert.throws(() => mapping.get("a"), failure);
	assert.throws(() => mapping.get("absent"), failure);
	assert.throws(() => mapping.withKey("x", mapping.at(0)), failure);
	assert.equal(mapping.snapshot().kind, "map");
	assert.ok(mapping.keyAt(0));
	parsed.dispose();
}
const cases = views.parse("__proto__: 1\né: 2\ne\u0301: 3\n'': 4\n---\n{}\n");
const exact = cases.unwrap().at(0);
for(const [i, key] of ["__proto__", "é", "e\u0301", ""].entries())
	assert.equal(exact.get(key).snapshot().n, BigInt(i + 1));
assert.equal(cases.unwrap().at(1).get("absent"), undefined);
assert.equal(exact.get("new"), undefined);
const added = exact.withKey("new", exact.get(""));
assert.equal(added.get("new").snapshot().n, 4n);
assert.equal(exact.get("new"), undefined);
const saved = exact.retain();
cases.dispose();
assert.equal(saved.get("__proto__").snapshot().n, 1n);
saved.dispose();
added.dispose();
const invalid = views.parse("[");
assert.throws(() => invalid.unwrap(), TypeError);
invalid.dispose();
const valid = views.parse("[null, true, .inf, -.inf, .nan, -0.0]\n---\ntext\n");
assert.deepEqual(valid.unwrap().at(0).snapshot().items, [
	{ kind: "null" }
	, { kind: "bool", b: true }
	, { kind: "float", f: { kind: "inf", positive: true } }
	, { kind: "float", f: { kind: "inf", positive: false } }
	, { kind: "float", f: { kind: "nan" } }
	, { kind: "float", f: { kind: "finite", f: -0 } }
]);
assert.equal(valid.unwrap().at(1).snapshot().s, "text");
const inf = valid.unwrap().at(0).at(2);
inf.snapshot().f.positive = false;
assert.equal(inf.snapshot().f.positive, true);
inf.snapshot().f.kind = "nan";
assert.equal(inf.snapshot().f.kind, "inf");
const zero = valid.unwrap().at(0).at(5);
assert.equal(zero.snapshot().f.f, -0);
assert.equal(zero.snapshot().f.f, -0);
valid.dispose();
assert.equal(api.close(), true);
console.log("Installed YAML View checks passed");

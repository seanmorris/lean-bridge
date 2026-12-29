/** @file Run beside the companion adapter in a source-free install of the owned package. */
import assert from "node:assert/strict";
import api from "@lean-bridge/yaml-views";
import { yamlViews } from "./api.mjs";

const views = yamlViews(api);
const root = views.parse("tasks: [lint, test]\nretries: 9007199254740993\nother: 7\n");
const doc = root.unwrap().at(0);
const tasks = doc.get("tasks");
assert.equal(tasks.kind, "seq");
assert.equal(tasks.size, 2);
assert.deepEqual(tasks.at(1).snapshot(), { kind: "str", s: "test" });
assert.equal(tasks.at(2), undefined);
assert.throws(() => tasks.at(-1), RangeError);
assert.equal(doc.get("missing"), undefined);
assert.deepEqual([...doc.entries()].map(([key]) => key.snapshot().s), ["tasks", "retries", "other"]);
const retained = tasks.retain();
const replacement = doc.get("other");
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
assert.throws(() => edited.withKey("expired", replacement), ReferenceError);
assert.equal(edited.get("retries").snapshot().n, 7n);
const copy = retained.snapshot();
copy.items[0].s = "detached";
assert.equal(retained.at(0).snapshot().s, "lint");
for(const view of [retained, edited, changed]) assert.equal(view.dispose(), true);
for(const [input, failure] of [["a: 1\na: 2\n", /Duplicate/u], ["? [a, b]\n: value\n", /scalar/u]])
{
	const parsed = views.parse(input);
	const mapping = parsed.unwrap().at(0);
	assert.throws(() => mapping.get("a"), failure);
	assert.equal(mapping.snapshot().kind, "map");
	parsed.dispose();
}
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
valid.dispose();
assert.equal(api.close(), true);
console.log("Installed YAML View checks passed");

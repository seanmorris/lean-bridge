/**
 * Replay the original tagged parser and optional plain conversion on real
 * multi-document streams. This control uses the unchanged local Wasm bundle.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { plainDocuments } from "../../../demos/lean-yaml/plain.mjs";
import { parse } from "../../../site-smgen/constraints/bundle/lean-yaml/runtime/lean-yaml.mjs";
import { canonical, digest } from "../m3/common.mjs";

const text = "---\n? [k, v]\n: 123456789012345678901234567890\n---\n__proto__: null\nfoo: true\n";
const stream = parse(text);
assert.equal(stream.ok.length, 2);
const before = structuredClone(stream);
assert.deepEqual(stream.ok[0].pairs[0][0], {
	kind: "seq", items: [{ kind: "str", s: "k" }, { kind: "str", s: "v" }]
});
const large = 123456789012345678901234567890n;
assert.deepEqual(stream.ok[0].pairs[0][1], { kind: "int", n: large });
assert.deepEqual(stream.ok[1].pairs[0], [{ kind: "str", s: "__proto__" }, { kind: "null" }]);
assert.match(plainDocuments(stream).error, /complex mapping key/);
assert.deepEqual(stream, before);
const ordinary = parse("---\n__proto__: null\nn: 123456789012345678901234567890\n---\nfoo: true\n");
const plain = plainDocuments(ordinary);
assert.equal(plain.ok.length, 2);
assert.equal(Object.getPrototypeOf(plain.ok[0]), null);
assert.equal(plain.ok[0].n, large);
assert.equal(plain.ok[0].__proto__, null);
assert.equal(plain.ok[1].foo, true);
const bundle = "../../../site-smgen/constraints/bundle/";
const files = ["../../../demos/lean-yaml/plain.mjs"
	, bundle + "lean-yaml/runtime/lean-yaml.mjs"
	, bundle + "lean-yaml/runtime/lean-yaml.wasm"
	, bundle + "shared/gallery-Cq8HB0IE.mjs"
	, bundle + "shared/gallery-DdUzuGdk.wasm"];
const sources = Object.fromEntries(files.map(p => [p, digest(readFileSync(new URL(p, import.meta.url)))]));
writeFileSync(process.argv[2], canonical({
	sources, text, documents: stream.ok.length, unchanged: true
	, typed: JSON.parse(JSON.stringify(stream, (_, v) => typeof v === "bigint" ? { bigint: String(v) } : v))
}));
console.log("Preserved tagged YAML, complex key, large integer and document boundaries");

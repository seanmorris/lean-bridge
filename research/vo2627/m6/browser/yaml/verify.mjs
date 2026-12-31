/**
 * Check the recorded evidence against the review and the earlier ordinary
 * build. No toolchain, engine or package is used.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { allowed, wrong } from "./mutations.mjs";
import { review } from "./review.mjs";

const here = import.meta.dirname;
const bytes = name => readFileSync(join(here, name));
const read = name => JSON.parse(bytes(name));
const digest = value => createHash("sha256").update(value).digest("hex");

// The review as written: nine operations over three types.
assert.equal(bytes("reviewed.binding-ir.json").toString(), JSON.stringify(review, null, 2) + "\n");
assert.equal(review.declarations.length, 9);
assert.deepEqual(review.types.map(type => type.kind), ["variant", "variant", "resource"]);
assert.equal(bytes("sources.sha256").toString().trim().split("\n").length, 26);
const configuration = read("lean-bridge.exports.json");
assert.deepEqual(Object.keys(configuration).sort(), ["modules", "schemaVersion", "targets"]);

// The earlier ordinary build pins the runtime and the ordinary package.
const pinned = new Map(read("../../../../vo2662/views-input.json").map(item => [item.name, item.sha256]));
const build = read("evidence/build.json"), receipt = read("evidence/package-set-receipt.json");
assert.equal(build.route, "reviewed");
assert.deepEqual(build.component, { id: "yamlviews@0.1.0", name: "yamlviews", version: "0.1.0" });
assert.equal(build.reviewedContractSha256, digest(bytes("reviewed.binding-ir.json")));
assert.equal(build.configurationSha256, digest(bytes("lean-bridge.exports.json")));
assert.equal(build.receiptSha256, digest(bytes("evidence/package-set-receipt.json")));
assert.equal(receipt.kind, "lean-bridge-package-set-receipt");
assert.deepEqual(receipt.profiles, build.profiles);
assert.equal(receipt.source.treeSha256, build.sourceTreeSha256);
for(const item of receipt.packages)
{
	const [artifact] = item.artifacts, recorded = build.archives[item.name];
	assert.deepEqual([recorded.path, recorded.bytes, recorded.sha256], [artifact.path, artifact.bytes, artifact.sha256]);
}
// The runtime is the one the Ticket and ordinary YAML packages already share.
const runtime = build.archives["@lean-bridge/runtime"], component = build.archives["@lean-bridge/yaml-views"];
assert.equal(runtime.sha256, pinned.get(basename(runtime.path)));
assert.ok(basename(runtime.path).includes(build.profiles[0].runtimeIdentity));
// The reviewed package is a different package with the same compiled code.
assert.equal(build.ordinary.archiveSha256, pinned.get(basename(component.path)));
assert.notEqual(component.sha256, build.ordinary.archiveSha256);
assert.notEqual(build.componentIdentitySha256, build.ordinary.componentIdentitySha256);
assert.deepEqual(build.ordinary.generatedSources, {
	compared: 8
	, linesLeftAfterMaskingDigests: { "metadata/compiler/owned/component.c": 1 }
});
const wasm = build.ordinary.componentWasm;
assert.equal(wasm.differingBytes - wasm.ofWhichHexDigits, 32);

// This environment reproduced the ordinary archives byte for byte.
const control = read("evidence/control.json");
assert.equal(control.reproduced.length, 2);
for(const item of control.reproduced) assert.equal(item.sha256, pinned.get(item.name));

// Every wrong contract was refused and every allowed change passed.
const negative = read("evidence/negative.json");
assert.deepEqual(negative.refused.map(item => item.name), wrong.map(([name]) => name));
assert.deepEqual(negative.allowed, allowed.map(([name]) => name));
assert.equal(negative.layers.schema + negative.layers.rules + negative.layers.comparison, wrong.length);
assert.ok(negative.refused.every(item => ["schema", "rules", "comparison"].includes(item.layer)));
const refused = read("evidence/refused.json");
assert.deepEqual([refused.error, refused.released], ["reviewed-ir-source-mismatch", false]);
assert.equal(negative.refused.find(item => item.name === refused.contract).detail, refused.field);

assert.deepEqual(read("evidence/installed.json"), {
	installed: "Installed YAML View checks passed"
	, worker: "Installed YAML worker checks passed"
});
console.log(`Reviewed YAML views evidence agrees: ${wrong.length} wrong contracts refused, one runtime shared with the ordinary route`);

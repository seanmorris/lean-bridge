#!/usr/bin/env node
/**
 * Reconcile live source citations for the installed release gate. Historical
 * artifacts, host targets and all observation stages stay byte-for-byte intact.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { sha256 } from "../src/capsule/node.mjs";
import { typeSurfaceEvidenceFiles } from "../src/adoption/type-surface-evidence-receipt.mjs";
import { reconcileDependentCheckedRecordSourcePins }
	from "../tests/helpers/dependent-checked-record-promotion.mjs";

const source = "aa1b1211e347f8372ee1ce34d99f75dc27f47058";
const original = "4cd9af7459b5771ce83cd972bd99897946563110";
const registration = "e7435aedc9f2b69ebeeff0948fc1e6c7d395061f";
const file = "docs/type-surface.v1.json";
const git = (...args) => execFileSync("git", args, { maxBuffer: 128 * 1024 * 1024 });
assert.deepEqual(process.argv.slice(2), [], "Usage: reconcile-installed-release-live-pins.mjs");
assert.equal(git("rev-parse", "HEAD").toString().trim(), source);
const text = await readFile(file, "utf8");
assert.equal(sha256(text), "69911e166e78dc761da35758ef1eee01a7d349424a48bfb8c20ba75457c26646");
const before = JSON.parse(text);
const files = typeSurfaceEvidenceFiles(before).filter(item => !item.path.startsWith("docs/evidence/"));
assert.equal(files.length, 2661);
const changed = new Set(git("diff", "--name-only", "--diff-filter=M", original, source)
	.toString().trim().split("\n"));
const current = new Map(), previous = new Map();
for(const entry of files)
{
	const digest = sha256(await readFile(entry.path));
	if(digest === entry.sha256) continue;
	assert.ok(changed.has(entry.path), entry.path);
	const baseline = entry.path === "src/adoption/test-profiles.mjs" ? registration : original;
	assert.equal(sha256(git("show", baseline + ":" + entry.path)), entry.sha256, entry.path);
	assert.equal(sha256(git("show", source + ":" + entry.path)), digest, entry.path);
	previous.set(entry.path, entry.sha256);
	current.set(entry.path, digest);
}
assert.equal(current.size, 123);
const { inventory, refreshed } = reconcileDependentCheckedRecordSourcePins(before, current);
assert.equal(refreshed, 1841);
const affected = inventory.evidence.filter(item => item.files.some(row => current.has(row.path)));
assert.equal(affected.length, 343);
// A round trip through the same field-only substitution must restore every
// byte, including any citations of the same digest outside the live sources.
const restored = reconcileDependentCheckedRecordSourcePins(inventory, previous);
assert.equal(restored.refreshed, refreshed);
const encode = value => JSON.stringify(value, null, 2) + "\n";
assert.ok(encode(restored.inventory) === text, "Unexpected non-citation change");
assert.equal(sha256(await readFile(file)), sha256(text));
const output = encode(inventory);
assert.equal(sha256(output), "3d921160ecb5516266f5ddd4ef8d95c0a25a5d14812396243010ca6bacb402ab");
await writeFile(file, output);
console.log({ paths: current.size, records: affected.length, refreshed, sha256: sha256(output) });

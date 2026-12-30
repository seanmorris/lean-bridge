/**
 * Reconcile the M4 evidence with the independent source plans and M1 pins.
 * No toolchain, consumer or executable archive is used for this check.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonical, digest } from "../m3/common.mjs";

const bytes = name => readFileSync(new URL(name, import.meta.url));
const read = name => JSON.parse(bytes(name));
const hash = value => digest(canonical(value));
const ir = read("../m3/evidence/api.binding-ir.v5.json");
const m3 = read("../m3/evidence/receipts.json");
const legacy = read("evidence/legacy.json");
const controls = read("evidence/negative.json");
assert.equal(controls.refused.length, 57);
assert.equal(new Set(controls.refused).size, controls.refused.length);
assert.equal(controls.dispatched, 0);
assert.equal(legacy.length, 2);
const signatures = [], identities = [];
for(const route of ["ordinary", "reviewed"])
{
	const path = "evidence/" + route + "/";
	const release = read(path + "release.json"), results = read(path + "results.json");
	const { bundle } = release;
	const c = bundle.contract;
	assert.equal(hash(release), digest(bytes(path + "release.json")));
	assert.equal(hash(c), bundle.identity);
	assert.equal(c.route, route);
	assert.equal(c.ir, hash(ir));
	assert.equal(c.review, route === "ordinary" ? null : c.ir);
	assert.equal(c.bindings, hash(ir.bindings));
	assert.equal(c.capability, "copied-values");
	assert.deepEqual(c.compiler, read("../m2/evidence/inputs.json"));
	assert.equal(c.sizes, digest(bytes(path + "sizes.txt")));
	assert.equal(bytes(path + "sizes.txt").toString().trim().split("\n").length, 53);
	assert.equal(c.scheme.depth, 128);
	assert.equal(c.scheme.wordBits, 64);
	assert.equal(c.scheme.carrier, 8);
	assert.equal(c.scheme.version, 1);
	assert.equal(c.scheme.transport, "vo-closed-copy-v1");
	for(const [name, sha] of Object.entries(c.source))
		assert.equal(digest(bytes(name)), sha, name);
	const plans = {};
	for(const profile of ["node-javascript", "node-typescript", "c"])
	{
		const row = m3.find(r => r.selection === "default" && r[route].plan.generator.id === profile);
		plans[profile] = row[route];
		assert.equal(plans[profile].plan.surface, c.signature);
	}
	assert.equal(hash(plans), c.plans);
	assert.equal(results.route, route);
	assert.equal(results.signature, c.signature);
	assert.deepEqual(results.results.map(r => [r.host, r.checks, r.rejected]), [
		["c", 696, 80], ["js", 821, 89], ["ts", 485, 44]
	]);
	assert.equal(results.results[0].live, 0);
	const before = read("../m1/v1/" + route + "/npm/consumer.json");
	const native = read("../m1/v1/" + route + "/c/consumer.json");
	const replayed = legacy.find(r => r.route === route);
	assert.equal(replayed.nodeArchive, before.archiveSha256);
	assert.equal(replayed.runtime, before.receipt.runtime.sha256);
	assert.deepEqual(replayed.js, { checks: before.checks, rejections: before.rejections });
	assert.equal(replayed.c, native.reports[0].checks);
	assert.equal(replayed.legacyReceipt, native.reports[0].receiptSha256);
	assert.deepEqual(replayed.cArchives, native.archives);
	assert.equal(replayed.strictTS, true);
	signatures.push([c.signature, c.layout, c.bindings, c.sizes, c.ir, c.leanSource, c.adapter]);
	identities.push(bundle.identity);
}
assert.deepEqual(signatures[0], signatures[1]);
assert.notEqual(identities[0], identities[1]);
console.log("M4 evidence agrees across ordinary and reviewed packages, M3 signatures and M1 controls");

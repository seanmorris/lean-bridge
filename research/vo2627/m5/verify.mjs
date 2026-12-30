/**
 * Reconcile offline evidence with the underlying copy graph, the hand
 * review, both release contracts, installed reports and pin inventories.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonical, digest } from "../m3/common.mjs";
import { authorize, project } from "./projection.mjs";
import { reviewed } from "./review.mjs";

const bytes = name => readFileSync(new URL(name, import.meta.url));
const read = name => JSON.parse(bytes(name));
const hash = v => digest(canonical(v));
const facts = read("evidence/facts.json");
const ir = read("../m3/evidence/api.binding-ir.v5.json");
const projection = project(ir, facts);
authorize(projection, canonical(reviewed));
authorize(projection, bytes("evidence/dictionary.json"));
assert.equal(new Set(projection.sites.map(s => s.site)).size, 10);
const signatures = new Set(), identities = new Set();
for(const route of ["ordinary", "reviewed"])
{
	const dir = "evidence/" + route + "/";
	const previous = read("../m4/" + dir + "release.json").bundle.contract;
	const release = read(dir + "release.json");
	const report = read(dir + "results.json");
	const { bundle } = release;
	const c = bundle.contract, d = c.dictionary;
	assert.equal(hash(release), digest(bytes(dir + "release.json")));
	assert.equal(hash(c), bundle.identity);
	identities.add(bundle.identity);
	const inherited = ["route", "scheme", "capability", "compiler", "stamps", "ir"
		, "review", "bindings", "signature", "plans", "sizes"];
	for(const field of inherited)
	{
		assert.deepEqual(c[field], previous[field], field);
	}
	assert.equal(c.sizes, digest(bytes(dir + "sizes.txt")));
	assert.equal(c.ir, hash(ir));
	assert.equal(c.route, route);
	assert.equal(d.version, 1);
	assert.equal(d.capability, "dictionary-copy");
	assert.equal(d.projection, hash(projection));
	assert.equal(d.review, route === "ordinary" ? null : hash(reviewed));
	assert.equal(d.facts, hash(facts));
	for(const [file, sha] of Object.entries(c.source)) assert.equal(digest(bytes(file)), sha, file);
	assert.equal(d.signature, report.signature);
	signatures.add(d.signature);
	assert.equal(report.route, route);
	assert.deepEqual(report.results.map(r => [r.host, r.checks, r.rejected]), [
		["c", 197, 13], ["js", 181, 44], ["ts", 89, 8]
	]);
	assert.equal(report.results[0].live, 0);
	assert.equal(report.results[1].traps, 0);
	for(const host of ["c", "node"])
	{
		assert.match(bundle.runtime[host], /^[0-9a-f]{64}$/u);
		assert.match(release.archives[host].receipt, /^[0-9a-f]{64}$/u);
		assert.match(release.archives[host].sha256, /^[0-9a-f]{64}$/u);
	}
}
assert.equal(signatures.size, 1);
assert.equal(identities.size, 2);
const controls = read("evidence/negative.json");
assert.equal(controls.dispatched, 0);
assert.equal(controls.refused.length, 89);
assert.equal(new Set(controls.refused).size, 89);
const yaml = read("evidence/yaml.json");
assert.equal(yaml.documents, 2);
assert.equal(yaml.typed.ok[0].pairs[0][0].kind, "seq");
assert.equal(yaml.unchanged, true);
console.log("M5 checked ten dictionary directions, two releases and 89 controls");

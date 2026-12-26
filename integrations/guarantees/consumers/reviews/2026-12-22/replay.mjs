/** @file Reconcile the recorded client behavior with this local review. No builds or installs. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sha256 } from "../../../../../src/capsule/node.mjs";
import { targets } from "../../check-client-sets.mjs";
import { families, inventoryInstalled } from "../../installed-inventory.mjs";

const read = path => readFileSync(new URL(path, import.meta.url));
const index = JSON.parse(read("index.json"));
// The original family summary predates these two npm fields. Compare them
// with the unmodified Node capture from 5b739c3, including for browser clients.
const nodeBytes = read("observed/node-evidence.json");
assert.equal(sha256(nodeBytes), "dfe609248386aa5d55a6919ada5f7cb843366c721db13d80c61b4447971cf998");
const npmIdentity = (saved, route, name) => {
	const coordinate = ["borrow", "transfer"].includes(name) ? "@owned/" + name : name;
	const { gate, checkedSha256 } = JSON.parse(nodeBytes).evidence.find(row =>
		row.route === route && row.coordinate === coordinate);
	return { ...saved, gate, checkedSha256 };
};
const observed = new Set([
	"node", "typescript", "browser", "react", "worker", "ruby-copies", "c-owned"
	, "jvm-intervals", "jvm-ownership", "jvm-callbacks"
	, "perl-intervals", "perl-borrow", "perl-transfer", "perl-callbacksubtypes"
	, "wit-intervals", "wit-callbacksubtypes"
]);
const inputs = new Map();
const results = inventoryInstalled((key, profile) => {
	const name = key === "node" && profile === "node-typescript" ? "typescript" : key;
	const file = (observed.has(name) ? "observed/" : "../../") + name + "-evidence.json";
	if(!inputs.has(file)) inputs.set(file, JSON.parse(read(file)));
	return inputs.get(file);
});

const report = (kind, name) => {
	const path = kind + "-" + name + ".json";
	const bytes = read(path);
	assert.equal(sha256(bytes), index.files.find(entry => entry.path === path)?.sha256, path);
	const data = JSON.parse(bytes);
	assert.equal(data.schemaVersion, 1);
	assert.equal(data.scope, "supplied-reports");
	assert.equal(data[kind], name);
	return data.observations;
};

test("source-checked local results, not independent build approval", () => {
	assert.deepEqual(results.issues, []);
	assert.deepEqual(results.archiveOnly, []);
	assert.equal(inputs.size, 43);
	assert.equal(index.schemaVersion, 1);
	assert.equal(index.kind, "installed-client-review");
	assert.equal(index.scope, "supplied-reports");
	assert.equal(index.independentBuildsVerified, false);
	assert.deepEqual(index.archiveOnly, []);
	assert.equal(index.observations, 136);
	assert.equal(index.packageSets, 96);
	assert.equal(index.sourceProjectsMatched, 96);
	assert.equal(index.files.length, 20);
});

for(const { family, rows } of results.reports)
{
	test("installed " + family + " clients", () => {
		const observations = report("family", family);
		assert.equal(rows.length, 8 * families[family].length);
		assert.equal(observations.length, rows.length);
		const sets = new Map();
		for(const [i, { profile, route, name, identity }] of rows.entries())
		{
			const { label, match, control, identity: saved } = observations[i];
			const target = family === "php" ? profile : targets[family];
			assert.equal(label, [profile, route, name].join("/"));
			assert.deepEqual(family === "npm" ? npmIdentity(saved, route, name) : saved, identity, label);
			assert.equal(match.label, label);
			assert.equal(match.target, target);
			assert.equal(match.bindingIrSha256, identity.binding);
			assert.equal(match.receiptKind, identity.receiptKind);
			if(identity.receiptKind === "set") assert.equal(match.receiptSha256, identity.receipt);
			for(const hash of [match.sourceTree, match.receiptSha256, match.runtimeIdentity])
				assert.match(hash, /^[a-f0-9]{64}$/u);
			assert.equal(control.id, [target, route, name].join("/"));
			assert.equal(control.missingReceipt, true);
			assert.equal(control.stale, "binding");
			if(family === "npm") assert.equal(new Set(control.changedArchives).size, 2);
			else assert.deepEqual(control.changedArchives.toSorted(), identity.archives.map(a => a.path).sort());
			const shared = { ...match, label: control.id, control, identity };
			if(sets.has(control.id)) assert.deepEqual(shared, sets.get(control.id));
			sets.set(control.id, shared);
		}
		assert.equal(sets.size, family === "php" ? 16 : 8);
	});
	if(families[family].length === 1) continue;
	for(const profile of families[family])
	{
		test("dedicated " + profile + " report", () => {
			const shared = report("family", family).filter(row => row.label.startsWith(profile + "/"));
			assert.equal(shared.length, 8);
			assert.deepEqual(report("profile", profile), shared);
		});
	}
}

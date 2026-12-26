/** @file Join the installed recursive Cargo checks to the Rustdoc and guide that ran. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";

const [reportPath, docsRoot] = process.argv.slice(2);
assert.ok(reportPath && docsRoot, "Pass rust-packages.json and the Rustdoc results directory");
const json = async path => JSON.parse(await readFile(path, "utf8"));
const report = await json(reportPath);
assert.equal(report.installedPackage, true);
assert.deepEqual(report.observations.map(row => row.reviewed), [false, true]);
const guide = await readFile(new URL("../../../docs/consume/rust.md", import.meta.url), "utf8");
const example = guide.split("### Recursive values\n")[1].split("\n### ")[0].split("```rust\n")[1].split("```")[0];
const results = [];
for(const row of report.observations)
{
	const route = row.reviewed ? "reviewed" : "ordinary";
	const docs = await json(join(docsRoot, route + ".json"));
	assert.match(row.publicSourceSha256, /^[a-f0-9]{64}$/);
	assert.equal(docs.publicSourceSha256, row.publicSourceSha256, route + " Rustdoc belongs to another build");
	assert.equal(row.documentation.sourceSha256, sha256(example), route + " ran a different guide example");
	assert.equal(docs.methods.length, row.exports);
	const methods = Object.fromEntries(docs.methods.map(method => [method.name, method.slots]));
	assert.equal(Object.keys(methods).length, row.exports);
	assert.deepEqual(methods.join_trees, row.reviewed ? ["first_tree", "second_tree"] : ["left", "right"]);
	assert.deepEqual(methods.grow, row.reviewed ? ["value0"] : ["value"]);
	assert.ok(row.checks > 100 && row.checkpoints > 10);
	assert.equal(row.stdout, "recursive-installed-ok:" + row.checks + "\n");
	assert.deepEqual(row.rejected.map(r => r.diagnostic), ["E0308", "E0308", "E0308", "E0599", "E0063", "E0308"]);
	assert.equal(row.rejectsGraphReceiptDrift, 3);
	const flags = [
		"offline", "emptyCargoHome", "installedSourcesRemoved", "authorSourcesRemoved"
		, "compilerFreeExecution", "deterministicReassembly"
		, "rejectsRegeneratedSourceDrift", "rejectsTamperedAssets"
		, "sharedRuntime", "forkRejection"
		, "crossCrateRetirement", "normalExitCleanup"
	];
	for(const flag of flags)
		assert.equal(row[flag], true, route + " missing " + flag);
	results.push({
		route, rustc: row.rustc, receiptSha256: row.packageReceiptSha256
		, bindingIrSha256: row.bindingIrSha256
		, publicSourceSha256: row.publicSourceSha256
		, guideSha256: row.documentation.sourceSha256
		, checks: row.checks
		, checkpoints: row.checkpoints
		, rejected: row.rejected.map(r => r.diagnostic), methods
	});
}
assert.deepEqual(Object.keys(results[0].methods).sort(), Object.keys(results[1].methods).sort());
console.log(JSON.stringify(results, null, 2));

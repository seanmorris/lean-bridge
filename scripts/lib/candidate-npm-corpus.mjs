/** @file Check the retained public-consumer reports and exact npm handoffs on both author routes. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { verifyComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";

export const corpusCandidate = "226b7fe8db2bfef130b0587bcfabd9b218e1f759";
export const successorNpmProduct = "c601940973e36c37c08b118f29538180f435b2ae";
export const corpusPackages = {
	callables: ["callables","installed npm primitive callables work in Node, strict TypeScript, browsers, React and workers"]
	, "structured-callables": ["structured","installed npm structured callbacks preserve all nine shapes in Node, strict TypeScript, browsers, React and workers"]
	, records: ["records","installed npm records preserve primitive fields and nested nominal values"]
};

// Only these pinned tests exercise the outstanding npm collection field positions.
export const fieldPackages = {
	lists: ["lists","installed npm Lists preserve sequence order, exact leaves and nested copied values"]
	, compounds: ["compounds","installed npm compounds preserve branches, product nesting and mixed fields"]
	, aliases: ["aliases","installed npm aliases preserve names, targets and exact transparent values"]
	, variants: ["variants","installed npm variants preserve constructor identity and typed copied payloads"]
	, recursive: ["recursive","installed npm recursive copies preserve finite values and reject cycles and excess depth"]
};
export const npmBatches = {"npm-corpus": corpusPackages,"npm-fields": fieldPackages};

// Keep the original corpus outcomes, including the nested primitive run in the structured caller.
export const npmCorpusClients={
	callables: {check: "checkCallables",files: ["callable-consumers/npm.mjs"],outcome: {checks: 8084,primitives: 19,wordBits: 32}}
	, records: {check: "checkRecords",files: ["record-consumers/npm.mjs"],outcome: {checks: 4257,primitives: 19,records: 7}}
	, "structured-callables": {check: "checkStructuredCallables",files: ["callable-consumers/npm.mjs","structured-callable-consumers/npm.mjs"],outcome: {checks: 133120,primitive: {checks: 8084,primitives: 19,wordBits: 32},rejections: 53,shapes: 9}}
};

/**
 * Enforce the original fixture's distinct public outcomes before retaining either build.
 *
 * @param fixture - Installed field fixture.
 * @param r - Result of the downstream public JS caller.
 */
export function checkFieldOutcome(fixture,r)
{
	assert.ok(Object.hasOwn(fieldPackages,fixture)); assert.equal(r.primitives,19);
	if(fixture==="compounds")
	{
		assert.equal(r.constructors,3); assert.ok(r.checks>3000); return;
	}
	const min = {lists: 25000,variants: 2000,aliases: 1000,recursive: 1000};
	assert.ok(r.checks>min[fixture]); assert.ok(r.rejections>=(fixture==="lists" ? 25 : 31));
}

/**
 * Check exactly the requested installed test passed, with no hidden skips, TODOs or failures.
 *
 * @param tap - Original Node test output.
 * @param name - Expected complete test name.
 */
export function checkCorpusTap(tap,name)
{
	assert.ok(tap.startsWith("TAP version 13\n"));
	assert.doesNotMatch(tap,/^not ok |^Bail out!|# (?:SKIP|TODO)\b/gmu);
	assert.deepEqual(tap.match(/^ok \d+ - .*$/gmu),["ok 1 - "+name]);
	assert.deepEqual(tap.match(/^# Subtest: .*$/gmu),["# Subtest: "+name]);
	assert.match(tap,/\n1\.\.1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms [\d.]+\n$/u);
}

/**
 * Read and verify the tarballs; a report or an old matching fixture name alone is insufficient.
 *
 * @param folder - One retained clean build.
 * @param fixture - Named public consumer.
 */
export async function checkCorpusBuild(folder,fixture)
{
	const [pkg,name] = corpusPackages[fixture] ?? fieldPackages[fixture], tap = await readFile(join(folder,"run.tap"),"utf8");
	checkCorpusTap(tap,name);
	const report = JSON.parse(await readFile(join(folder,"npm/report.json")));
	assert.equal(report.schemaVersion,1);
	assert.deepEqual(report.runs.map(row=>row.path),["ordinary-source","reviewed-ir"]);
	const routes = [];
	for(const row of report.runs)
	{
		assert.equal(row.offlineInstall,true); assert.equal(row.compilerFreePath,true);
		assert.equal(row.sourceRelocatedBeforeInstallation,true);
		if(Object.hasOwn(fieldPackages,fixture)) checkFieldOutcome(fixture,row.result);
		assert.deepEqual(row.typescript,{strict: true,executed: true});
		assert.match(row.consumerSha256,/^[a-f0-9]{64}$/u);
		assert.match(row.sourceSha256,/^[a-f0-9]{64}$/u);
		assert.deepEqual(row.browsers.map(b=>b.engine),["chromium","firefox","webkit"]);
		for(const browser of row.browsers)
		{
			assert.ok(browser.version);
			assert.deepEqual(browser.result,{page: row.result,worker: row.result,react: row.result});
		}
		if(fixture==="records")
		{
			assert.equal(row.result.records,7); assert.equal(row.result.primitives,19); assert.ok(row.result.checks>3000);
		}
		if(fixture==="callables")
		{
			assert.equal(row.result.primitives,19); assert.equal(row.result.wordBits,32); assert.ok(row.result.checks>8000);
		}
		if(fixture==="structured-callables")
		{
			assert.equal(row.result.shapes,9); assert.ok(row.result.checks>100000 && row.result.rejections>40);
			assert.equal(row.result.primitive.primitives,19); assert.ok(row.result.primitive.checks>8000);
			assert.equal(row.sourceRemovedBeforeInstallation,true); assert.equal(row.packagesRelocatedBeforeInstallation,true);
		}
		const receiptPath = join(folder,"npm",row.path,"component-package-receipt.json");
		await verifyComponentPackageReceipt({receiptPath});
		const raw = await readFile(receiptPath);
		assert.equal(raw.toString(),canonicalJson(row.receipt));
		assert.equal(row.receipt.package.package,pkg+"@1.0.0");
		routes.push({
			path: row.path,sourceSha256: row.sourceSha256
			, consumerSha256: row.consumerSha256
			, component: row.receipt.package.sha256,runtime: row.receipt.runtime.sha256
			, receipt: sha256(raw),result: row.result});
	}
	return routes;
}

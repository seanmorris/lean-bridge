/** @file Check the retained public-consumer reports and exact npm handoffs on both author routes. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { verifyComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";

export const corpusCandidate = "226b7fe8db2bfef130b0587bcfabd9b218e1f759";
export const corpusPackages = {
	callables: ["callables","installed npm primitive callables work in Node, strict TypeScript, browsers, React and workers"]
	, "structured-callables": ["structured","installed npm structured callbacks preserve all nine shapes in Node, strict TypeScript, browsers, React and workers"]
	, records: ["records","installed npm records preserve primitive fields and nested nominal values"]
};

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
	const [pkg,name] = corpusPackages[fixture], tap = await readFile(join(folder,"run.tap"),"utf8");
	checkCorpusTap(tap,name);
	const report = JSON.parse(await readFile(join(folder,"npm/report.json")));
	assert.equal(report.schemaVersion,1);
	assert.deepEqual(report.runs.map(row=>row.path),["ordinary-source","reviewed-ir"]);
	const routes = [];
	for(const row of report.runs)
	{
		assert.equal(row.offlineInstall,true); assert.equal(row.compilerFreePath,true);
		assert.equal(row.sourceRelocatedBeforeInstallation,true);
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

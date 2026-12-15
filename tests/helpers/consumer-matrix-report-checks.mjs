/** @file Validate the support-summary wiring against the actual coverage producer. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {aggregateConsumerMatrix, matrixMarkdown} from "../../scripts/lib/consumer-matrix-report.mjs";
import {createConsumerPerformance} from "../../src/adoption/consumer-performance.mjs";
import {readConsumerSupport} from "../../src/adoption/consumer-support.mjs";

const workflowPath = ".github/workflows/consumer-matrix.yml";
const revision = "a".repeat(40);

const observation = item => ({
	schemaVersion: 2
	, consumer: item.id
	, declaredState: item.state
	, testResult: "passed"
	, packageInstallation: item.packageInstallation
	, realLeanExecution: item.realLeanExecution
	, blocker: item.blocker
	, command: item.testCommand
	, performance: createConsumerPerformance({
		consumer: item.id
		, operation: "generated API fixture call"
		, timingMode: item.id === "wit-wasi" ? "whole-invocation" : "steady-state"
		, scope: "installed consumer fixture"
		, iterations: 1000
		, durationNanoseconds: 100000
	})
});

/**
 * Exercise both the CLI artifact layout and the workflow's closed set of jobs.
 *
 * @param evidence - Checked output of the repaired package comparison.
 */
export async function checkMatrixReport(evidence)
{
	const workflow = await readFile(workflowPath, "utf8");
	const summary = workflow.split("\n  support-summary:\n")[1];
	assert.match(summary, /merge-multiple: false/u);
	assert.match(summary, /LEAN_BRIDGE_CONSUMER_NEEDS: \$\{\{ toJSON\(needs\) \}\}/u);
	assert.ok(summary.includes("--workflow " + workflowPath));
	assert.ok(workflow.includes("node scripts/compare-package-repair-coverage.mjs --check"));
	const ids = [...summary.matchAll(/^ {6}- ([\w-]+)$/gmu)].map(match => match[1]);
	const needs = Object.fromEntries(ids.map(id => [id, {result: "success"}]));
	const installed = JSON.stringify({...evidence, revision});
	needs.documentation.outputs = {installed, unrelated: "do-not-export"};
	const aggregate = context => aggregateConsumerMatrix({result: "passed"}, workflow, JSON.stringify(context), revision);
	const good = aggregate(needs);
	assert.equal(good.result, "passed");
	assert.deepEqual(Object.keys(good.jobs).sort(), ids.sort());
	assert.doesNotMatch(JSON.stringify(good), /do-not-export/u);
	for(const result of ["failure", "skipped", "cancelled"])
	{
		const bad = aggregate({...needs, "host-null-systems": {result}});
		assert.equal(bad.result, "failed");
		assert.match(matrixMarkdown(bad), new RegExp("host-null-systems: " + result, "u"));
	}
	assert.equal(aggregate({...needs, extra: {result: "success"}}).result, "failed");
	assert.equal(aggregate({...needs, "wasi-qualifications": undefined}).result, "failed");
	const invalidClaims = [null, "{", installed.replace(revision, "b".repeat(40))
		, JSON.stringify({...evidence, revision, profiles: {...evidence.profiles, kotlin: undefined}})
		, JSON.stringify({...evidence, revision, verifiedOnRepair: evidence.installable - 1})
		, JSON.stringify({...evidence, revision, compilerControlsVerifiedOnRepair: 0})];
	for(const invalid of invalidClaims)
	{
		const bad = aggregate({...needs, documentation: {result: "success", outputs: {installed: invalid}}});
		assert.equal(bad.result, "failed");
		assert.equal(bad.retained, null);
	}

	const dir = await mkdtemp(join(tmpdir(), "consumer-report-"));
	try
	{
		const results = join(dir, "results"), output = join(dir, "report.json");
		const check = async (status, live = true) => {
			const args = ["scripts/consumer-ci.mjs", "summary", "--results", results, "--output", output];
			if(live) args.push("--workflow", workflowPath);
			const run = spawnSync(process.execPath, args, {
				encoding: "utf8"
				, env: {
					...process.env
					, GITHUB_SHA: revision
					, GITHUB_STEP_SUMMARY: ""
					, LEAN_BRIDGE_CONSUMER_NEEDS: JSON.stringify(needs)
				}
			});
			assert.equal(run.status, status, run.stderr);
			return JSON.parse(await readFile(output, "utf8"));
		};
		const contract = await readConsumerSupport();
		const save = async item => {
			const path = join(results, item.id);
			await mkdir(path);
			await writeFile(join(path, "row.json"), JSON.stringify(observation(item)));
		};
		await mkdir(results);
		assert.equal((await check(1)).validationError, "missing-consumer-results");
		for(const item of contract.consumers) await save(item);
		const report = await check(0);
		assert.equal(report.consumers.length, contract.consumers.length);
		assert.equal(report.retained.installed, evidence.installable);
		assert.equal((await check(0, false)).jobs, undefined);
		await mkdir(join(results, "duplicate"));
		await writeFile(join(results, "duplicate", "row.json"), JSON.stringify(observation(contract.consumers[0])));
		const duplicate = await check(1);
		assert.equal(duplicate.validationError, "duplicate-consumer-result");
		assert.equal(duplicate.result, "failed");
		assert.equal(duplicate.jobs.documentation, "success");
	}
	finally
	{
		await rm(dir, {recursive: true, force: true});
	}
}

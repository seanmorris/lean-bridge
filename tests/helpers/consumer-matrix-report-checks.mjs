/** @file Validate the support-summary wiring against the actual coverage producer. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdir, mkdtemp, readFile, rename, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {aggregateConsumerMatrix, matrixMarkdown} from "../../scripts/lib/consumer-matrix-report.mjs";
import {createConsumerPerformance} from "../../src/adoption/consumer-performance.mjs";
import {readConsumerSupport} from "../../src/adoption/consumer-support.mjs";

const workflowPath = ".github/workflows/consumer-matrix.yml";
const revision = "a".repeat(40);

// A package-suite failure must not erase the independent five-profile npm
// contribution to the optional-parameter matrix, or turn the job green.
const checkOptionalNpmProducer = workflow => {
	const job = workflow.split("\n  node-consumers:\n")[1].split(/^ {2}[\w-]+:$/mu)[0];
	const steps = job.split(/^ {6}- name: /mu);
	const inputs = steps.find(step => step.includes("id: npm_package_inputs\n"));
	const packages = steps.find(step => step.includes("node --test tests/generic-records.test.mjs"));
	const producer = steps.find(step => step.includes("id: optional_parameters_npm\n"));
	assert.ok(inputs && packages && producer);
	assert.ok(steps.indexOf(inputs) < steps.indexOf(packages) && steps.indexOf(packages) < steps.indexOf(producer));
	for(const step of [inputs, packages, producer]) assert.doesNotMatch(step, /^ {8}continue-on-error:/mu);
	assert.doesNotMatch(inputs, /^ {8}if:/mu);
	for(const file of ["main.mjs", "main.wasm"])
		assert.ok(inputs.includes("test -s build/consumer-ci-runtime/lazy/" + file + "\n"));
	assert.ok(inputs.includes("test -x build/locked-lake-engine/bin/lean-bridge-component-engine\n"));
	assert.ok(producer.includes("if: ${{ !cancelled() && steps.npm_package_inputs.outcome == 'success' }}\n"));
	assert.match(producer, /^ {8}run: bash scripts\/run-optional-parameter-npm-ci\.sh$/mu);
	const upload = steps[steps.indexOf(producer) + 1];
	assert.match(upload, /^ {8}if: always\(\)$/mu);
	assert.ok(upload.includes("name: optional-parameter-node-browser-${{ github.sha }}"));
	assert.match(upload, /^ {10}if-no-files-found: error$/mu);
};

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

// Use the same projection that supplies the GitHub output, not the larger
// in-memory comparison. Otherwise a missing workflow field goes unnoticed.
const projectCoverage = (workflow, comparison) => {
	const step = workflow.split("\n        id: coverage\n")[1].split("\n      - name:")[0];
	const command = "node scripts/compare-package-repair-coverage.mjs --check --process-audits --require-complete |";
	assert.match(step, /set -euo pipefail\n\s*node scripts\/compare-package-repair-coverage\.mjs/u);
	assert.ok(step.includes(command));
	const filter = step.split(command)[1].match(/^\s*jq -ce --arg revision "\$GITHUB_SHA" '([^']+)' \|/u);
	assert.ok(filter);
	const projected = spawnSync("jq", ["-ce", "--arg", "revision", revision, filter[1]], {
		input: JSON.stringify(comparison), encoding: "utf8"
	});
	assert.equal(projected.status, 0, projected.error?.message ?? projected.stderr);
	assert.equal(projected.stdout.trim().split("\n").length, 1);
	return JSON.parse(projected.stdout);
};

/**
 * Exercise both the CLI artifact layout and the workflow's closed set of jobs.
 *
 * @param comparison - Checked output of the repaired package comparison.
 */
export async function checkMatrixReport(comparison)
{
	const workflow = await readFile(workflowPath, "utf8");
	checkOptionalNpmProducer(workflow);
	const summary = workflow.split("\n  support-summary:\n")[1];
	assert.match(summary, /merge-multiple: false/u);
	assert.match(summary, /LEAN_BRIDGE_CONSUMER_NEEDS: \$\{\{ toJSON\(needs\) \}\}/u);
	assert.ok(summary.includes("--workflow " + workflowPath));
	const evidence = projectCoverage(workflow, comparison);
	const ids = [...summary.matchAll(/^ {6}- ([\w-]+)$/gmu)].map(match => match[1]);
	const needs = Object.fromEntries(ids.map(id => [id, {result: "success"}]));
	const installed = JSON.stringify(evidence);
	needs.documentation.outputs = {installed, unrelated: "do-not-export"};
	const inventory = JSON.parse(await readFile("docs/type-surface.v1.json", "utf8"));
	const aggregate = context => aggregateConsumerMatrix({result: "passed"}, workflow, JSON.stringify(context), revision, inventory);
	const good = aggregate(needs);
	assert.equal(good.result, "passed");
	const audit = comparison.processAuditIndex;
	assert.deepEqual(good.retained.processes, {indexed: audit.indexed, original: audit.original});
	assert.ok(matrixMarkdown(good).includes("Process evidence: " + audit.indexed + " audited positions"));
	for(const job of ["node-consumers", "optional-parameter-matrix", "npm-publication", "owned-dotnet-values", "php-wasm-runtime"])
		assert.equal(aggregate({...needs, [job]: {result: "failure"}}).result, "failed");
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
	const swapped = structuredClone(evidence);
	swapped.profiles.java.installed--;
	swapped.profiles.kotlin.installed++;
	const reduced = structuredClone(evidence);
	reduced.profiles.perl.compilerOnly--;
	reduced.earlierCompilerOnly--;
	reduced.compilerControlsVerifiedOnRepair--;
	const processClaims = [
		undefined, {...audit, overlaps: []}
		, {...audit, overlaps: {duplicate: ["a", "b"]}}
		, {...audit, unclassified: 1}, {...audit, indexed: audit.indexed - 1}
		, {...audit, notIndexed: audit.notIndexed + 1}
		, {...audit, original: audit.original - 1}
		, {...audit, profiles: {...audit.profiles, perl: undefined}}
	];
	for(const edit of [
		rows => { rows.java.indexed--; rows.kotlin.indexed++; }
		, rows => { rows.python.unclassified++; }
		, rows => { rows.rust.notIndexed--; }
		, rows => { rows.perl.indexed++; rows.perl.original--; rows.perl.notIndexed--; }
		, rows => { rows.perl.indexed -= 0.5; rows.perl.original += 0.5; rows.perl.notIndexed += 0.5; }
	]) {
		const altered = structuredClone(audit);
		edit(altered.profiles);
		for(const field of ["indexed", "original", "notIndexed"])
			altered[field] = Object.values(altered.profiles).reduce((sum, row) => sum + row[field], 0);
		processClaims.push(altered);
	}
	const invalidClaims = [null, "{", installed.replace(revision, "b".repeat(40))
		, ...processClaims.map(processAuditIndex => JSON.stringify({...evidence, processAuditIndex}))
		, JSON.stringify({...swapped, revision})
		, JSON.stringify({...reduced, revision})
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
		const check = async (status, live = true, context = needs) => {
			const args = ["scripts/consumer-ci.mjs", "summary", "--results", results, "--output", output];
			if(live) args.push("--workflow", workflowPath);
			const run = spawnSync(process.execPath, args, {
				encoding: "utf8"
				, env: {
					...process.env
					, GITHUB_SHA: revision
					, GITHUB_STEP_SUMMARY: ""
					, LEAN_BRIDGE_CONSUMER_NEEDS: JSON.stringify(context)
				}
			});
			assert.equal(run.status, status, run.stderr);
			return JSON.parse(await readFile(output, "utf8"));
		};
		const contract = await readConsumerSupport();
		const folder = shard => join(results, "consumer-results-" + shard + "-" + revision);
		const layout = {
			node: ["node-javascript", "node-typescript"], browser: ["browser-javascript"]
			, "native-c-family": ["c", "cpp"], "native-python": ["python"]
			, "native-rust": ["rust"], "managed-dotnet": ["dotnet"]
			, "managed-jvm": ["jvm"], "managed-ruby": ["ruby"]
			, "php-native": ["php-native"], "php-wasm": ["php-wasm"]
			, wasi: ["wit-wasi"], perl: ["perl"]
		};
		await mkdir(results);
		assert.equal((await check(1)).validationError, "missing-consumer-results");
		for(const [shard, consumers] of Object.entries(layout))
		{
			await mkdir(folder(shard));
			for(const id of consumers)
			{
				const item = contract.consumers.find(row => row.id === id);
				await writeFile(join(folder(shard), id + ".json"), JSON.stringify(observation(item)));
			}
		}
		const report = await check(0);
		assert.equal(report.consumers.length, contract.consumers.length);
		assert.equal(report.retained.installed, evidence.installable);
		assert.deepEqual(report.retained.processes, good.retained.processes);
		assert.equal(report.artifacts.cpp, "consumer-results-native-c-family-" + revision);
		// Exercise the exit code with every live consumer and upstream job green.
		// A gap or duplicate in retained evidence must still stop the workflow.
		for(const index of [undefined, {...audit, overlaps: {duplicate: ["a", "b"]}}])
		{
			const context = structuredClone(needs);
			context.documentation.outputs.installed = JSON.stringify({...evidence, processAuditIndex: index});
			const failed = await check(1, true, context);
			assert.equal(failed.complete, true);
			assert.equal(failed.retained, null);
			assert.equal(failed.result, "failed");
			assert.equal(failed.consumers.length, contract.consumers.length);
		}
		assert.equal((await check(0, false)).jobs, undefined);
		const correct = join(folder("managed-jvm"), "jvm.json");
		const outside = join(dir, "jvm.json");
		await rename(correct, outside);
		const incomplete = await check(1);
		assert.deepEqual(incomplete.missingConsumers, ["jvm"]);
		assert.equal(incomplete.consumers.length, contract.consumers.length - 1);
		assert.equal(incomplete.artifacts.cpp, report.artifacts.cpp);
		assert.match(matrixMarkdown(incomplete), /Missing consumers: jvm/u);
		await rename(outside, correct);
		const mismatches = [
			join(folder("managed-ruby"), "jvm.json")
			, join(folder("managed-jvm"), "ruby.json")
			, join(results, "consumer-results-managed-jvm-" + "b".repeat(40), "jvm.json")
		];
		for(const wrong of mismatches)
		{
			await mkdir(dirname(wrong), {recursive: true});
			await rename(correct, wrong);
			assert.equal((await check(1)).validationError, "wrong-consumer-artifact");
			await rename(wrong, correct);
		}
		await mkdir(join(results, "duplicate"));
		await writeFile(join(results, "duplicate", "jvm.json"), await readFile(correct));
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

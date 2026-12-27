/** @file The PHP-Wasm observation job checks out only its reporter, so the reporter must run from those files alone. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { createConsumerPerformance } from "../../src/adoption/consumer-performance.mjs";

const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
const job = workflow.split("\n  php-wasm-observations:\n")[1].split("\n  php-multi-profile:\n")[0];
const patterns = job.split("          sparse-checkout: |\n")[1]
	.split("          sparse-checkout-cone-mode")[0].trim().split("\n").map(line => line.trim());
const result = "build/consumer-ci/results/php-wasm.json";

/**
 * Copy the job's checkout into an empty folder outside the repository and run its record step there.
 *
 * @param t - Test context that removes the folder.
 * @param omitted - A listed file to leave out, to show what a missing module does.
 */
const record = async (t, omitted = null) => {
	const root = await mkdtemp(join(tmpdir(), "isolated-reporter-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	for(const pattern of patterns)
	{
		if(pattern === omitted) continue;
		await mkdir(dirname(join(root, pattern)), { recursive: true });
		await cp(pattern.slice(1), join(root, pattern));
	}
	// The job downloads this file from the PHP-Wasm consumer job.
	await mkdir(join(root, "build/consumer-ci/performance"), { recursive: true });
	await writeFile(join(root, "build/consumer-ci/performance/php-wasm.json"), JSON.stringify(createConsumerPerformance({
		consumer: "php-wasm", operation: "fixture", timingMode: "steady-state"
		, scope: "installed", iterations: 10, durationNanoseconds: 1000
	})));
	// The step's own script, with the three results it reads from the workflow set to success.
	const step = job.split("      - name: Record PHP observations\n")[1].split("\n      - name: ")[0];
	const script = step.split("        run: |\n")[1].split("\n").map(line => line.replace(/^ {10}/u, "")).join("\n")
		.replaceAll(/\$\{\{ (?:needs\.[a-z-]+\.result|steps\.performance\.outcome) \}\}/gu, "success");
	assert.doesNotMatch(script, /\$\{\{/u);
	const env = { ...process.env, PATH: dirname(process.execPath) + ":" + process.env.PATH };
	// The job sets neither variable; with a family set the reporter takes a different path.
	delete env.LEAN_BRIDGE_CI_FAMILY;
	delete env.LEAN_BRIDGE_CI_PROFILE;
	const run = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], { cwd: root, env, encoding: "utf8" });
	return { root, run };
};

test("the PHP-Wasm observation job checks out exact files only", () => {
	assert.ok(patterns.length >= 3);
	// A folder or a wildcard here would let this test copy more than the job has.
	for(const pattern of patterns) assert.match(pattern, /^\/[A-Za-z0-9._/-]+\.(?:mjs|json)$/u, pattern);
	assert.equal(new Set(patterns).size, patterns.length);
	assert.match(job, /node scripts\/consumer-ci\.mjs record --consumer php-wasm --output build\/consumer-ci\/results\/php-wasm\.json /u);
});

test("the PHP-Wasm observation reporter runs from only the files its job checks out", async t => {
	const { root, run } = await record(t);
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /^php-wasm: passed$/mu);
	const written = JSON.parse(await readFile(join(root, result), "utf8"));
	assert.equal(written.consumer, "php-wasm");
	assert.equal(written.testResult, "passed");
	assert.equal(written.packageInstallation, true);
	assert.equal(written.realLeanExecution, true);
});

test("the isolated reporter run fails when a module it imports is left out of the checkout", async t => {
	const imported = patterns.filter(pattern => pattern.endsWith(".mjs") && pattern !== "/scripts/consumer-ci.mjs");
	assert.ok(imported.length > 0);
	for(const omitted of imported)
	{
		const { run } = await record(t, omitted);
		assert.notEqual(run.status, 0, omitted);
		assert.match(run.stderr, /ERR_MODULE_NOT_FOUND/u, omitted);
		assert.ok(run.stderr.includes(omitted.slice(1)), omitted);
	}
});

/**
 * Require the six-hour job limit for all three native profiles and retain
 * the earlier evidence for the original C/C++ timeout change.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { beforeFinRefinementSource } from "./fin-refinement-source-history.mjs";

const path = ".github/workflows/consumer-matrix.yml";
const oldBudget = "    timeout-minutes: 240\n";
const previousBudget = "    # Run 37873560469 cut the c-family Compare step off at 240 minutes while it was still\n    # passing tests. Python and Rust keep their 240-minute budget.\n    timeout-minutes: ${{ matrix.profile == 'c-family' && 360 || 240 }}\n";
const newBudget = "    timeout-minutes: 360\n";
// The authenticated pre-fix workflow (d6070cb) and its unchanged native steps.
const previousSha256 = "1e7839d9b11cf76a009d5a2440f0daf87cde5e5733da70f9169249042324bc84";
const reviewedBudgetSha256
	= "0c5b81683de3d568297530531e9f92626b22d43053a6bf78df38f5b56301e2a1";
const stepsSha256 = "2ccbafde74289fbc06688d9a851b3a3d597cd2b58db2bf45147e40deb834d812";
const nativeJob = workflow => /^ {2}native-consumers:\n[\s\S]*?(?=^ {2}[a-z][a-z0-9-]*:\n)/mu.exec(workflow)?.[0];

/**
 * The per-profile budget GitHub evaluates from the job's timeout expression.
 *
 * @param job - The native-consumers job.
 */
export const nativeConsumerBudgets = job => {
	const lines = [...job.matchAll(/^ {4}timeout-minutes: (.+)$/gmu)];
	assert.equal(lines.length, 1, "exactly one job budget");
	assert.equal(lines[0][1], "360", "one six-hour job budget for every native profile");
	const profiles = /^ {6}matrix:\n {8}profile: \[([a-z, -]+)\]$/mu.exec(job)[1].split(", ");
	return Object.fromEntries(profiles.map(profile => [profile, Number(lines[0][1])]));
};

/**
 * Check the live budget independently from the historical milestone.
 * Only authenticated edits may be reversed to reach the pinned digests.
 *
 * @param workflow - Complete workflow being checked.
 */
export const assertNativeConsumerBudget = workflow => {
	const liveJob = nativeJob(workflow); assert.ok(liveJob);
	assert.ok(liveJob.includes(newBudget)
		, "the current budget belongs to the native job");
	assert.deepEqual(nativeConsumerBudgets(liveJob)
		, { "c-family": 360, python: 360, rust: 360 });
	assert.doesNotMatch(liveJob.split("    steps:\n")[0], /continue-on-error/u);
	const current = beforeFinRefinementSource(
		path, workflow, reviewedBudgetSha256
	);
	assert.equal(sha256(current), reviewedBudgetSha256
		, "reach the authenticated budget milestone");
	assert.equal(current.split(previousBudget).length, 2
		, "the earlier reviewed budget appears once");
	assert.equal(sha256(current.replace(previousBudget, oldBudget)), previousSha256
		, "preserve every native step, report gate, upload, enforcement and other job");
	const reviewedJob = nativeJob(current); assert.ok(reviewedJob);
	assert.equal(sha256(reviewedJob.split(/^ {6}- name: /mu).slice(1).join(""))
		, stepsSha256, "every step at the reviewed budget boundary is unchanged");
};

test("all native profiles have 360-minute budgets; every native gate is unchanged", async () => {
	assertNativeConsumerBudget(await readFile(path, "utf8"));
});

test("the native budget guard refuses shorter, wider or unbounded budgets, lost gates and other jobs' changes", async () => {
	const current = await readFile(path, "utf8"), job = nativeJob(current);
	const changedJob = update => current.replace(job, update(job));
	const mutations = [
		changedJob(text => text.replace(newBudget, oldBudget))
		, changedJob(text => text.replace(newBudget, previousBudget))
		, changedJob(text => text.replace(newBudget, "    timeout-minutes: 361\n"))
		, changedJob(text => text.replace(newBudget, ""))
		, changedJob(text => text.replace(newBudget, newBudget.repeat(2)))
		, changedJob(text => text.replace(newBudget, newBudget + "    continue-on-error: true\n"))
		, changedJob(text => text.replace("tests/reviewed-fin-refusals.test.mjs", "tests/reviewed-fin-refusals.test.mjs --test-name-pattern=none"))
		, changedJob(text => text.replace("          test -s build/reviewed-fin-refusals/fin-containers.json\n", ""))
		, changedJob(text => text.replace("            build/reviewed-fin-refusals/\n", ""))
		, changedJob(text => text.replace("      - name: Enforce native consumer support\n        if: always() && ", "      - name: Enforce native consumer support\n        if: false && "))
		, current.replace("  wasi-consumer:\n", "  wasi-consumer:\n    # changed\n")
	];
	assert.equal(mutations.length, 11);
	for(const changed of mutations)
	{
		assert.notEqual(changed, current, "mutation must change the workflow");
		assert.throws(() => assertNativeConsumerBudget(changed), assert.AssertionError);
	}
});

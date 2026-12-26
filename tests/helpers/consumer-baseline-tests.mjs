/** @file Independent profile checks and their shared installation baselines. */
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { captureBaseline, families, joinBaselines, profileEvidence } from "../../scripts/lib/consumer-baselines.mjs";
import { readConsumerSupport } from "../../src/adoption/consumer-support.mjs";
import { createConsumerPerformance } from "../../src/adoption/consumer-performance.mjs";

const context = { GITHUB_SHA: "a".repeat(40), GITHUB_RUN_ID: "17", GITHUB_RUN_ATTEMPT: "1" };

test("join fresh family measurements to exactly the originating profile", async t => {
	const contract = await readConsumerSupport();
	const items = [];
	for(const [family, { owner, profiles }] of Object.entries(families))
	{
		const root = await mkdtemp(join(tmpdir(), "baseline-"));
		t.after(() => rm(root, { recursive: true, force: true }));
		const env = { ...context, LEAN_BRIDGE_CI_FAMILY: family, LEAN_BRIDGE_CONSUMER_PERFORMANCE_DIR: root };
		for(const consumer of Object.values(profiles).flat())
		{
			const performance = createConsumerPerformance({
				consumer, operation: "fixture", timingMode: "steady-state"
				, scope: "test", iterations: 1000, durationNanoseconds: 100000
			});
			await writeFile(join(root, consumer + ".json"), JSON.stringify(performance));
		}
		await captureBaseline(family, owner, env);
		await assert.rejects(captureBaseline(family, owner, env), { code: "EEXIST" });
		for(const [profile, ids] of Object.entries(profiles))
			for(const consumer of ids)
			{
				const declared = contract.consumers.find(entry => entry.id === consumer);
				const row = {
					schemaVersion: 2, consumer
					, declaredState: declared.state, testResult: "passed"
					, realLeanExecution: true
					, packageInstallation: true
					, performance: null
					, blocker: declared.blocker
					, command: declared.testCommand };
				const selected = { ...env, LEAN_BRIDGE_CI_PROFILE: profile };
				items.push(await profileEvidence(row, contract, selected));
				if(profile === owner)
				{
					const focused = await profileEvidence(row, contract, { ...selected, LEAN_BRIDGE_CI_FOCUSED: "true" });
					assert.equal(focused.performance.consumer, consumer);
				}
			}
	}
	const collect = input => joinBaselines(input, contract, context);
	assert.equal(collect(items).length, 7);
	assert.equal(joinBaselines(items, contract, { ...context, GITHUB_RUN_ATTEMPT: "2" }).length, 7);
	assert.throws(() => collect(items.slice(1)));
	assert.throws(() => collect([...items, items[0]]));
	const owner = items.find(row => row.profile === "rust");
	for(const mutate of [
		row => row.run = "16"
		, row => row.revision = "b".repeat(40)
		, row => row.profile = "python"
		, row => row.attempt = "2"
		, row => row.baseline.python = row.baseline.cpp
		, row => delete row.baseline.c
		, row => row.baseline.extra = row.baseline.cpp
		, row => row.baseline.python.durationNanoseconds = -1
	]){
		const changed = structuredClone(owner);
		mutate(changed);
		assert.throws(() => collect(items.map(item => item === owner ? changed : item)));
	}
	owner.baseline = null;
	assert.deepEqual(collect(items).filter(item => item.testResult === "failed").map(item => item.consumer), ["c", "cpp", "python", "rust"]);
});

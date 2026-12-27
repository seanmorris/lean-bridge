/** @file Independent profile checks and their shared installation baselines. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { captureBaseline, families, joinBaselines, profileEvidence } from "../../scripts/lib/consumer-baselines.mjs";
import { readConsumerSupport } from "../../src/adoption/consumer-support.mjs";
import { createConsumerPerformance } from "../../src/adoption/consumer-performance.mjs";

const context = { GITHUB_SHA: "a".repeat(40), GITHUB_RUN_ID: "17", GITHUB_RUN_ATTEMPT: "1" };

test("the CLI runs only two family suites, joins fourteen consumers, and reruns a focused suite", async t => {
	const root = await mkdtemp(join(tmpdir(), "consumer-join-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const results = join(root, "results"), report = join(root, "report.json");
	const calls = join(root, "calls");
	await writeFile(join(root, "npm"), '#!/bin/sh\necho "$*" >> "$CALLS"\n', { mode: 0o755 });
	const invoke = (variables, ...args) => {
		const env = { ...context, CALLS: calls, PATH: root + ":" + process.env.PATH, ...variables };
		const result = spawnSync(process.execPath, ["scripts/consumer-ci.mjs", ...args], { env, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr);
	};
	const record = async (env, consumer, destination) => {
		const path = join(root, consumer + ".json");
		await writeFile(path, JSON.stringify(createConsumerPerformance({
			consumer, operation: "fixture", timingMode: "steady-state"
			, scope: "test", iterations: 10, durationNanoseconds: 1000
		})));
		invoke(env, "record", "--consumer", consumer, "--output", destination, "--performance", path);
	};
	const familyIds = new Set();
	for(const [family, { profiles }] of Object.entries(families))
	{
		const dir = join(root, family);
		await mkdir(dir);
		const env = { LEAN_BRIDGE_CI_FAMILY: family, LEAN_BRIDGE_CONSUMER_PERFORMANCE_DIR: dir };
		for(const id of Object.values(profiles).flat())
		{
			familyIds.add(id);
			await writeFile(join(dir, id + ".json"), JSON.stringify(createConsumerPerformance({
				consumer: id, operation: "fixture", timingMode: "steady-state"
				, scope: "installed", iterations: 10, durationNanoseconds: 1000
			})));
		}
		for(const [profile, ids] of Object.entries(profiles))
		{
			const selected = { ...env, LEAN_BRIDGE_CI_PROFILE: profile };
			invoke(selected, "baseline");
			for(const id of ids) await record(selected, id, join(results, id + ".json"));
		}
	}
	for(const { id } of (await readConsumerSupport()).consumers)
		if(!familyIds.has(id)) await record({}, id, join(results, id + ".json"));
	invoke({}, "summary", "--results", results, "--output", report, "--baselines", "shared");
	const summary = JSON.parse(await readFile(report, "utf8"));
	assert.equal(summary.result, "passed");
	assert.equal(summary.consumers.length, 14);
	for(const row of summary.consumers)
		if(familyIds.has(row.consumer)) assert.equal(row.performance.scope, "installed");
	const focus = {
		LEAN_BRIDGE_CI_FAMILY: "native", LEAN_BRIDGE_CI_PROFILE: "python"
		, LEAN_BRIDGE_CI_FOCUSED: "true", LEAN_BRIDGE_CONSUMER_PERFORMANCE_DIR: root
	};
	invoke(focus, "baseline");
	const diagnostic = join(root, "diagnostic.json");
	await record(focus, "python", diagnostic);
	assert.equal(JSON.parse(await readFile(diagnostic, "utf8")).schemaVersion, 2);
	for(const status of ["success", "failure", "skipped", ""])
	{
		const path = join(root, "split-" + status + ".json");
		await record({ ...focus, LEAN_BRIDGE_SPLIT_NATIVE: "true", LEAN_BRIDGE_COMPANION: status }, "python", path);
		const result = JSON.parse(await readFile(path, "utf8"));
		assert.equal(result.testResult, status === "success" ? "passed" : "failed");
		assert.equal(result.performance.consumer, "python");
	}
	assert.equal(await readFile(calls, "utf8"),
		"run test:consumer:native\nrun test:consumer:managed\nrun test:consumer:native\n");
});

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
	const trial = { ...context, LEAN_BRIDGE_SPLIT_NATIVE: "true" };
	assert.throws(() => joinBaselines(items, contract, trial), /companion/u);
	const split = items.map(item => ["python", "c-family"].includes(item.profile)
		? { ...item, companion: "success" } : item);
	assert.equal(joinBaselines(split, contract, trial).length, 7);
	assert.throws(() => collect(split));
	for(const item of split.filter(row => row.companion))
	{
		for(const companion of [undefined, "failed", "skipped", "cancelled", "unknown"])
		{
			const changed = split.map(row => row === item ? { ...item, companion } : row);
			assert.throws(() => joinBaselines(changed, contract, trial), /companion/u);
			const recorded = await profileEvidence(item.checks, contract, {
				...trial, LEAN_BRIDGE_CI_FAMILY: "native"
				, LEAN_BRIDGE_CI_PROFILE: item.profile
				, LEAN_BRIDGE_COMPANION: companion
			});
			assert.equal(recorded.checks.testResult, "failed");
			assert.equal(recorded.checks.realLeanExecution, false);
			assert.equal(recorded.checks.packageInstallation, false);
		}
	}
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

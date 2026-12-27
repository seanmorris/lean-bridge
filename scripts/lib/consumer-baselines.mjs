/** @file Join per-profile checks to the same run's Nix installation measurements. */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { validateConsumerResult } from "../../src/adoption/consumer-support.mjs";

export const families = {
	native: { owner: "rust", profiles: { "c-family": ["c", "cpp"], python: ["python"], rust: ["rust"] } }
	, managed: { owner: "dotnet", profiles: { dotnet: ["dotnet"], jvm: ["jvm"], ruby: ["ruby"] } }
};

const identity = env => {
	const { GITHUB_SHA: revision, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt } = env;
	assert.match(revision, /^[a-f0-9]{40}$/u);
	assert.match(run, /^[1-9]\d*$/u);
	assert.match(attempt, /^[1-9]\d*$/u);
	return { revision, run, attempt };
};
const needsCompanion = (profile, env) => env.LEAN_BRIDGE_SPLIT_NATIVE === "true"
	&& (profile === "python" || profile === "c-family");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const expected = family => Object.values(families[family].profiles).flat();
const checkMeasurements = (family, measurements) => {
	assert.deepEqual(Object.keys(measurements).sort(), expected(family).sort());
	for(const [id, value] of Object.entries(measurements)) assert.equal(value.consumer, id);
};

// This file is created only after the entire installation suite exits successfully.
// Capture its data immediately, before later tests can write performance files.
/**
 * Seal measurements from the installed packages before running profile tests.
 *
 * @param family - Native or managed suite.
 * @param profile - Owning runner profile.
 * @param env - Run identity and measurement directory.
 */
export async function captureBaseline(family, profile, env = process.env)
{
	const root = env.LEAN_BRIDGE_CONSUMER_PERFORMANCE_DIR;
	const measurements = {};
	for(const id of expected(family)) measurements[id] = await load(join(root, id + ".json"));
	checkMeasurements(family, measurements);
	await writeFile(join(root, "baseline.json"), JSON.stringify({
		...identity(env), family, profile, measurements
	}), { flag: "wx" });
}

/**
 * Record the checks for one consumer, pending the family measurement.
 *
 * @param row - Local test results.
 * @param contract - Consumer support contract.
 * @param env - Matrix and run identity.
 */
export async function profileEvidence(row, contract, env = process.env)
{
	const { LEAN_BRIDGE_CI_FAMILY: family, LEAN_BRIDGE_CI_PROFILE: profile } = env;
	const group = families[family];
	assert.ok(group.profiles[profile].includes(row.consumer));
	const source = { ...identity(env), family, profile };
	const extra = {};
	if(needsCompanion(profile, env))
	{
		extra.companion = env.LEAN_BRIDGE_COMPANION === "success" ? "success" : "failed";
		if(extra.companion !== "success")
			row = { ...row, testResult: "failed", packageInstallation: false, realLeanExecution: false };
	}
	const owner = env.LEAN_BRIDGE_CI_FOCUSED === "true" || group.owner === profile;
	let baseline = null;
	if(owner)
	{
		try
		{
			const file = await load(join(env.LEAN_BRIDGE_CONSUMER_PERFORMANCE_DIR, "baseline.json"));
			const { measurements, ...origin } = file;
			assert.deepEqual(origin, source);
			checkMeasurements(family, measurements);
			baseline = measurements;
		}
		catch(error)
		{
			if(error.code !== "ENOENT" || row.testResult !== "failed") throw error;
		}
	}
	// A focused job never produces a fragment for the full summary.
	if(env.LEAN_BRIDGE_CI_FOCUSED === "true")
	{
		const result = { ...row, performance: baseline?.[row.consumer] ?? null };
		validateConsumerResult(result, contract, { allowFailed: true });
		return result;
	}
	return { kind: "consumer-profile-v1", ...source, ...extra, consumer: row.consumer, checks: row, baseline };
}

/**
 * Require all profiles and exactly one complete suite per family.
 *
 * @param observations - Downloaded rows in artifact order.
 * @param contract - Consumer support contract.
 * @param env - Workflow run identity.
 */
export function joinBaselines(observations, contract, env = process.env)
{
	const current = identity(env);
	const rows = [...observations];
	for(const [family, { owner, profiles }] of Object.entries(families))
	{
		const members = rows.filter(row => expected(family).includes(row.consumer));
		assert.deepEqual(members.map(row => row.consumer).sort(), expected(family).sort(), family + " profile coverage");
		const producer = members.find(row => row.profile === owner);
		assert.ok(producer, family + " baseline owner missing");
		const { baseline } = producer;
		if(baseline !== null) checkMeasurements(family, baseline);
		for(const item of members)
		{
			assert.equal(item.kind, "consumer-profile-v1");
			assert.equal(item.family, family);
			assert.equal(item.revision, current.revision);
			assert.equal(item.run, current.run);
			// GitHub retains successful siblings when retrying a failed job.
			assert.match(item.attempt, /^[1-9]\d*$/u);
			assert.ok(Number(item.attempt) <= Number(current.attempt));
			assert.ok(profiles[item.profile]?.includes(item.consumer));
			assert.equal(item.checks.consumer, item.consumer);
			if(needsCompanion(item.profile, env))
				assert.ok(item.companion === "success" || (item.companion === "failed" && item.checks.testResult === "failed"),
					"Missing or failed companion for " + item.profile);
			else assert.equal(item.companion, undefined);
			assert.equal(item.checks.performance, null);
			if(item !== producer) assert.equal(item.baseline, null);
			const row = { ...item.checks, performance: baseline?.[item.consumer] ?? null };
			if(!baseline)
			{
				row.testResult = "failed";
				row.packageInstallation = false;
				row.realLeanExecution = false;
			}
			validateConsumerResult(row, contract, { allowFailed: true });
			rows[rows.indexOf(item)] = row;
		}
	}
	return rows;
}

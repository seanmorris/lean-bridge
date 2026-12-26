/**
 * Verify the filtered-engine repair preserves all earlier source and support claims.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("component engine closure history authenticates exact changes without changing support claims", async t => {
	// Node loads test modules before applying --test-name-pattern. The filtered
	// engine checks run in sparse checkouts without the release history ledgers.
	const { beforeFinRefinementSource } = await import("./fin-refinement-source-history.mjs");
	const { sourceAtHistoryMilestone, withHistorySourcePins } = await import("./source-history-test-source.mjs");
	const { beforeCliImportRepairSource, cliImportRepairHistoryPath } = await import("./cli-import-repair-history.mjs");
	const {
		beforeComponentEngineClosureSource, componentEngineClosureChangedPaths
		, componentEngineClosureHistoryPath, componentEngineClosurePredecessor
		, reverseComponentEngineClosureUpdate
	} = await import("./component-engine-closure-history.mjs");
	const record = JSON.parse(await readFile(componentEngineClosureHistoryPath));
	assert.equal(record.schemaVersion, 1); assert.equal(record.milestone, "component-engine-closure-source-v1");
	assert.equal(record.predecessorCommit, componentEngineClosurePredecessor);
	assert.deepEqual(record.updates.map(update => update.path), componentEngineClosureChangedPaths);
	const original = path => execFileSync("git", ["show", `${componentEngineClosurePredecessor}:${path}`], { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
	for(const update of record.updates)
	{
		const current = beforeFinRefinementSource(
			update.path, await readFile(update.path, "utf8"), update.currentSha256
		);
		const previous = reverseComponentEngineClosureUpdate(current, update);
		assert.equal(previous, original(update.path));
		assert.equal(beforeComponentEngineClosureSource(update.path, current), previous);
		assert.equal(beforeComponentEngineClosureSource(update.path, current, update.currentSha256), current);
		assert.equal(beforeComponentEngineClosureSource(update.path, previous), previous);
		assert.equal(beforeFinRefinementSource(update.path, current, update.previousSha256), previous);
		assert.equal(beforeComponentEngineClosureSource(update.path, current + "unknown"), current + "unknown");
		const mutations = [item => { item.path = "unknown"; }
			, item => { item.previousSha256 = "0".repeat(64); }
			, item => { item.currentSha256 = "0".repeat(64); }
			, item => { item.edits = []; }, item => { item.edits[0].start = -1; }
			, item => { item.edits[0].current += "unknown"; }];
		for(const mutate of mutations)
		{
			const changed = structuredClone(update); mutate(changed);
			assert.throws(() => reverseComponentEngineClosureUpdate(current, changed));
		}
	}
	const inventoryPath = "docs/type-surface.v1.json", expected = JSON.parse(original(inventoryPath));
	assert.equal(beforeComponentEngineClosureSource(inventoryPath, await sourceAtHistoryMilestone(componentEngineClosureHistoryPath, inventoryPath)), original(inventoryPath));
	let pins = 0;
	for(const entry of expected.evidence) for(const file of entry.files)
	{
		const update = record.updates.find(item => item.path === file.path);
		if(update && file.sha256 === update.previousSha256)
		{ file.sha256 = update.currentSha256; pins++; }
	}
	assert.ok(pins > 0); assert.deepEqual(JSON.parse(beforeCliImportRepairSource(inventoryPath, await sourceAtHistoryMilestone(cliImportRepairHistoryPath, inventoryPath))), await withHistorySourcePins(cliImportRepairHistoryPath, expected));
	assert.equal(expected.evidence.length, 480); assert.equal(expected.observations.length, 575);
	t.diagnostic(`${pins} current-source pins refreshed; all support claims unchanged`);
});

test("component engine closure writer refuses an unrelated checkout before writing", async t => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-component-engine-closure-history-guard-"));
	t.after(() => rm(root, { recursive: true }));
	const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
	const git = args => execFileSync("git", args, { cwd: root, env, stdio: "pipe" });
	git(["init", "--quiet"]);
	git(["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "commit", "--allow-empty", "--quiet", "-m", "unrelated"]);
	const result = spawnSync(process.execPath, [resolve("scripts/update-component-engine-closure-history.mjs")], { cwd: root, env, encoding: "utf8" });
	assert.equal(result.status, 1); assert.match(result.stderr, /draft-only/u);
	assert.deepEqual(await readdir(root), [".git"]);
});

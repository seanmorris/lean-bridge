/**
 * Authenticate the inherited checked-record documentation replay repair.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
	beforeInheritedDocsReplayRepairSource
	, inheritedDocsReplayRepairAddedPaths
	, inheritedDocsReplayRepairChangedPaths
	, inheritedDocsReplayRepairHistoryPath
	, inheritedDocsReplayRepairImplementation
	, inheritedDocsReplayRepairIntegrationPaths
	, inheritedDocsReplayRepairPredecessor
	, reverseInheritedDocsReplayRepairUpdate
} from "./inherited-docs-replay-repair-source-history.mjs";
import {
	beforeFinRefinementSource, finRefinementNormalizationPaths
} from "./fin-refinement-source-history.mjs";
import { sha256 } from "./source-history-digest.mjs";
import { sourceAtFinHistoryRecordSource } from "./source-at-fin-history-milestone.mjs";

const sourceAt = (path, expected, reader) => sourceAtFinHistoryRecordSource(
	inheritedDocsReplayRepairHistoryPath, path, expected, reader
);

const git = args => execFileSync("git", args
	, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });

test("inherited docs replay repair restores every source", async () => {
	const record = JSON.parse(await readFile(
		inheritedDocsReplayRepairHistoryPath, "utf8"));
	assert.equal(record.schemaVersion, 1);
	assert.equal(record.milestone, "inherited-docs-replay-repair-source-v1");
	assert.equal(record.predecessorCommit, inheritedDocsReplayRepairPredecessor);
	assert.equal(record.implementationCommit, inheritedDocsReplayRepairImplementation);
	assert.deepEqual(record.updates.map(item => item.path)
		, inheritedDocsReplayRepairChangedPaths);
	assert.deepEqual(record.integrationUpdates.map(item => item.path)
		, inheritedDocsReplayRepairIntegrationPaths);
	assert.deepEqual(record.additions.map(item => item.path)
		, inheritedDocsReplayRepairAddedPaths);
	for(const update of record.updates)
	{
		const current = await sourceAt(update.path
			, update.currentSha256, beforeInheritedDocsReplayRepairSource);
		const previous = git(["show"
			, `${inheritedDocsReplayRepairPredecessor}:${update.path}`]);
		assert.equal(reverseInheritedDocsReplayRepairUpdate(
			current, update), previous, update.path);
		assert.equal(beforeFinRefinementSource(
			update.path, current, update.previousSha256), previous, update.path);
		assert.ok(finRefinementNormalizationPaths.includes(update.path));
	}
	for(const update of record.integrationUpdates)
	{
		const current = await sourceAt(update.path
			, update.currentSha256, beforeInheritedDocsReplayRepairSource);
		const previous = git(["show"
			, `${inheritedDocsReplayRepairImplementation}:${update.path}`]);
		assert.equal(reverseInheritedDocsReplayRepairUpdate(
			current, update), previous, update.path);
		assert.ok(finRefinementNormalizationPaths.includes(update.path));
	}
	for(const addition of record.additions)
		assert.equal(sha256(await sourceAt(
			addition.path, addition.currentSha256))
		, addition.currentSha256, addition.path);
});

test("inherited docs replay repair range is exact", () => {
	assert.equal(git(["rev-parse"
		, `${inheritedDocsReplayRepairImplementation}^`]).trim()
	, inheritedDocsReplayRepairPredecessor);
	assert.deepEqual(git(["diff", "--name-only"
		, inheritedDocsReplayRepairPredecessor
		, inheritedDocsReplayRepairImplementation])
		.trim().split("\n").sort()
	, [...inheritedDocsReplayRepairChangedPaths].sort());
});

test("inherited docs replay repair rejects alteration", async () => {
	const record = JSON.parse(await readFile(
		inheritedDocsReplayRepairHistoryPath, "utf8"));
	const update = structuredClone(record.updates[0]);
	const current = await sourceAt(update.path
		, update.currentSha256, beforeInheritedDocsReplayRepairSource);
	update.currentSha256 = "0".repeat(64);
	assert.throws(() => reverseInheritedDocsReplayRepairUpdate(current, update));
});

test("inherited docs replay writer refuses unrelated checkouts", async t => {
	const root = await mkdtemp(join(
		tmpdir(), "lean-inherited-docs-replay-repair-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const env = Object.fromEntries(Object.entries(process.env)
		.filter(([key]) => !key.startsWith("GIT_")));
	const run = args => execFileSync("git", args
		, { cwd: root, env, stdio: "pipe" });
	run(["init", "--quiet"]);
	run(["-c", "user.name=Test", "-c", "user.email=test@example.invalid"
		, "-c", "commit.gpgsign=false", "commit", "--allow-empty", "--quiet"
		, "-m", "unrelated"]);
	const result = spawnSync(process.execPath, [resolve(
		"scripts/update-inherited-docs-replay-repair-source-history.mjs"
	)], { cwd: root, env, encoding: "utf8" });
	assert.equal(result.status, 1);
	assert.match(result.stderr, /implementation commit/u);
	assert.deepEqual(await readdir(root), [".git"]);
});

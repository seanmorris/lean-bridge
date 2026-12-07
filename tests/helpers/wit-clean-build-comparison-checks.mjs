/** @file Guard against self-comparisons and missing or drifting WIT handoffs. */
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { assertCompileSteps, compareOwnedBuilds, readOwnedBuild } from "../../scripts/lib/owned-clean-build-comparison.mjs";
import { ownedCheckedRecordHostedRoutes } from "./owned-checked-record-hosted-contracts.mjs";

const build = id => {
	const source = {
		runId: id, jobId: id+2, artifactId: id+4, runner: "GitHub Actions "+id
		, zipSha256: String(id).repeat(64), acceptanceSha256: String(id+2).repeat(64)
	};
	const routes = ownedCheckedRecordHostedRoutes.map(route => {
		const archives = [{path: "archives/test.tar.gz", sha256: "b".repeat(64), bytes: 42}];
		return {route, receiptSha256: "a".repeat(64), archives, checks: 14};
	});
	return {profile: "wit", candidate: "1".repeat(40), source, routes};
};

test("reject a changed acceptance receipt or a different commit before opening the ZIP", async t => {
	const dir = await mkdtemp(join(tmpdir(), "wit-build-pin-"));
	t.after(() => rm(dir, {recursive: true, force: true}));
	const commit = "c".repeat(40);
	const bytes = JSON.stringify({schemaVersion: 1, scope: "wit-owned-checked-records", candidate: commit});
	await writeFile(join(dir, "acceptance.json"), bytes);
	await assert.rejects(readOwnedBuild("wit", commit, dir, "a".repeat(64)), /trusted digest/u);
	await assert.rejects(readOwnedBuild("wit", "d".repeat(40), dir, sha256(bytes)), {code: "ERR_ASSERTION"});
});

test("require a compiler invocation for each route, not just passing install or reassembly tests", () => {
	const lines = ownedCheckedRecordHostedRoutes.map(route => "# wit/" + route + ": Compiling checked native Lean exports");
	const log = Buffer.from(lines.join("\n"));
	assertCompileSteps("wit", log,sha256(log));
	assert.throws(() => assertCompileSteps("wit", log,"a".repeat(64)), /Wrong acceptance log/u);
	for(const entries of [lines.slice(1), [...lines, lines[0]]])
	{
		const changed = Buffer.from(entries.join("\n"));
		assert.throws(() => assertCompileSteps("wit", changed,sha256(changed)), /Expected one compilation/u);
	}
});

test("different Actions wrappers do not make identical package bytes differ", () => {
	const result = compareOwnedBuilds(build(1),build(2));
	assert.equal(result.status, "identical");
	assert.equal(result.routes.length, 4);
	assert.ok(result.routes.every(row => row.differences.length === 0));
});

test("reject the same run on another attempt, reused jobs/runners/uploads, other commits and missing routes", () => {
	const first = build(1);
	for(const key of ["runId", "jobId", "artifactId", "runner"])
	{
		const second = build(2);
		second.source[key] = first.source[key];
		second.source.attempt = 2;
		assert.throws(() => compareOwnedBuilds(first,second), /Not two independent builds/u);
	}
	assert.throws(() => compareOwnedBuilds(first, {...build(2), candidate: "c".repeat(40)}), /different commits/u);
	const partial = build(2);
	partial.routes.pop();
	assert.throws(() => compareOwnedBuilds(first,partial));
});

test("report all affected routes, including a receipt-only change and a changed package", () => {
	const second = build(2);
	second.routes[0].receiptSha256 = "c".repeat(64);
	second.routes[1].archives[0].sha256 = "d".repeat(64);
	second.routes[2].checks++;
	const result = compareOwnedBuilds(build(1),second);
	assert.equal(result.status, "different");
	assert.deepEqual(result.routes.map(row => row.differences), [["receiptSha256"],["archives"],["checks"],[]]);
	assert.equal(result.routes[1].rebuild.archives[0].sha256, "d".repeat(64));
});

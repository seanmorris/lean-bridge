/** @file Exercise trust boundaries without downloading a package or making a network request. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertOwnedCandidateArtifact, assertOwnedCandidateRun, selectOwnedCandidateJob } from "../../scripts/lib/owned-candidate-origin.mjs";
import { assertManagedCandidateRoute, copyCandidateZip } from "../../scripts/lib/owned-candidate-replay.mjs";
import { Readable, Writable } from "node:stream";
import { ownedCheckedRecordHostedLanes } from "./owned-checked-record-hosted-contracts.mjs";

const sha = "c".repeat(40), repo = {full_name: "seanmorris/lean-bridge"};
const run = {
	id: 42, run_attempt: 2, repository: repo, head_repository: repo
	, path: ".github/workflows/owned-checked-record-npm-browser.yml"
	, status: "completed", conclusion: "success", head_sha: sha
};
const lane = ownedCheckedRecordHostedLanes.javascript;
const job = {
	name: lane.job, run_id: 42, run_attempt: 2, head_sha: sha
	, conclusion: "success", started_at: "2026-01-01T00:00:00Z"
	, completed_at: "2026-01-01T00:30:00Z"
};
const artifact = {
	name: lane.prefix + "-" + sha, workflow_run: {id: 42, head_sha: sha}
	, expired: false, size_in_bytes: 1800, created_at: job.completed_at
};

test("accept the selected successful scoped producer and its upload", () => {
	assertOwnedCandidateRun("javascript", run, "42", sha);
	assertOwnedCandidateArtifact("javascript", run, job, artifact);
});
test("reject another candidate, a fork, an unrelated workflow or an unfinished or failed run", () => {
	for(const changes of [
		{head_sha: "d".repeat(40)}, {head_repository: {full_name: "fork/repo"}}
		, {path: lane.workflow}, {status: "in_progress"}, {conclusion: "failure"}
	]) assert.throws(() => assertOwnedCandidateRun("javascript", {...run,...changes}, "42", sha));
});
test("reject stale rerun evidence and artifacts that are unavailable or too large", () => {
	for(const changes of [
		{created_at: "2025-12-31T23:59:59Z"}, {expired: true}
		, {size_in_bytes: 129 * 1024 ** 2}, {workflow_run: {id: 41, head_sha: sha}}
	]) assert.throws(() => assertOwnedCandidateArtifact("javascript", run, job, {...artifact,...changes}));
	assert.throws(() => assertOwnedCandidateArtifact("javascript", run, {...job,run_attempt: 1}, artifact));
});

test("PHP-Wasm cannot use npm jobs, artifacts or a native PHP workflow", () => {
	const php = ownedCheckedRecordHostedLanes["php-wasm"];
	const producer = {...run,path: php.workflow,event: "workflow_dispatch"}, build = {...job,name: php.job};
	const upload = {...artifact,name: php.prefix + "-" + sha};
	assertOwnedCandidateRun("php-wasm", producer, "42", sha);
	assertOwnedCandidateArtifact("php-wasm", producer, build, upload);
	assert.throws(() => assertOwnedCandidateRun("php-wasm", run, "42", sha));
	assert.throws(() => assertOwnedCandidateRun("javascript", producer, "42", sha));
	assert.throws(() => assertOwnedCandidateRun("php-native", producer, "42", sha));
	assert.throws(() => assertOwnedCandidateRun("php-wasm", {...producer,event: "schedule"}, "42", sha));
	assert.throws(() => assertOwnedCandidateArtifact("php-wasm", producer, job, upload));
	assert.throws(() => assertOwnedCandidateArtifact("php-wasm", producer, build, artifact));
});

test("WIT requires a WIT-only dispatch, original upload and bounded WIT-sized ZIP", () => {
	const wit = ownedCheckedRecordHostedLanes.wit, producer = {...run,path: wit.workflow,event: "workflow_dispatch"};
	const build = {...job,id: 71,name: wit.job}, upload = {...artifact,name: wit.prefix+"-"+sha,size_in_bytes: 246798249};
	assertOwnedCandidateRun("wit", producer, "42", sha);
	assert.equal(selectOwnedCandidateJob("wit", {jobs: [build],total_count: 1}), 71);
	assertOwnedCandidateArtifact("wit", producer, build, upload);
	for(const jobs of [[job], [job, build], [build, build], []])
		assert.throws(() => selectOwnedCandidateJob("wit", {jobs,total_count: jobs.length}));
	assert.throws(() => selectOwnedCandidateJob("wit", {jobs: [build],total_count: 2}));
	assert.throws(() => assertOwnedCandidateRun("wit", {...producer,event: "schedule"}, "42", sha));
	assert.throws(() => assertOwnedCandidateArtifact("wit", producer, build, artifact));
	assert.throws(() => assertOwnedCandidateArtifact("wit", producer, {...build,run_attempt: 1}, upload));
	assert.throws(() => assertOwnedCandidateArtifact("wit", producer, build, {...upload,size_in_bytes: 256*1024**2+1}));
});

test("WIT checks relocated stdout, result-only coverage and the reassembled package digest", () => {
	const route = "ordinary-result-only", digest = "b".repeat(64);
	const receipt = {packages: [{artifacts: [{path: "archives/test.tar.gz",sha256: digest}]}]};
	const repeated = {"wit-wasi": {checks: 14,stdout: "owned-checked-record-result-only-wit-wasi:14\n"}};
	const entry = {route,repeated,reassembled: {packages: [{archive: "test.tar.gz",sha256: digest}]}};
	const row = {route,checks: {"wit-wasi": 14}};
	assertManagedCandidateRoute("wit",entry,row,receipt);
	assert.throws(() => assertManagedCandidateRoute("wit",{...entry,repeated: {}},row,receipt));
	assert.throws(() => assertManagedCandidateRoute("wit",entry,{...row,checks: {"wit-wasi": 4}},receipt));
	assert.throws(() => assertManagedCandidateRoute("wit",{...entry,reassembled: {packages: []}},row,receipt));
});

test("candidate ZIP download rejects truncated and oversized streams", async () => {
	const copy = n => copyCandidateZip(Readable.from([Buffer.from("abc")]),
		new Writable({write: (chunk, encoding, done) => done()}), n);
	await copy(3);
	await assert.rejects(copy(4), /Incomplete candidate ZIP/u);
	await assert.rejects(copy(2), /exceeds advertised size/u);
});

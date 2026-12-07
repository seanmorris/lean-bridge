/** @file Compare release bytes, not the logs and timestamps in their Actions ZIPs. */
import assert from "node:assert/strict";
import { readFile, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { extractCallbackSubtypeHostedArtifact, inspectCallbackSubtypeHostedArtifact } from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import { ownedCheckedRecordHostedLanes, ownedCheckedRecordHostedRoutes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import { assertOwnedCandidateRun, assertOwnedCandidateArtifact } from "./owned-candidate-origin.mjs";

const lane = ownedCheckedRecordHostedLanes.wit;

/**
 * Require the hosted compiler diagnostic once for each route, not just an archive upload.
 *
 * @param log - Original acceptance TAP bound to the authenticated upload.
 * @param digest - Log identity from the successful WIT verifier.
 */
export function assertWitCompileSteps(log, digest)
{
	assert.equal(sha256(log), digest, "Wrong WIT acceptance log");
	const lines = log.toString("utf8").split(/\r?\n/u);
	for(const route of ownedCheckedRecordHostedRoutes)
	{
		const marker = "# wit/" + route + ": Compiling checked native Lean exports";
		assert.equal(lines.filter(line => line === marker).length, 1, "Expected one compilation for " + route);
	}
}

/**
 * Reopen a successful WIT verifier bundle using an independently retained acceptance hash.
 *
 * @param candidate - Requested full Git commit.
 * @param directory - Output from check:candidate:wit.
 * @param pin - SHA-256 of the previously accepted receipt, from the evidence ledger.
 */
export async function readWitBuild(candidate, directory, pin)
{
	assert.match(candidate, /^[a-f0-9]{40}$/u);
	assert.match(pin, /^[a-f0-9]{64}$/u);
	const root = await realpath(directory), bytes = await readFile(join(root, "acceptance.json"));
	assert.equal(sha256(bytes), pin, "Acceptance receipt differs from its trusted digest");
	const acceptance = JSON.parse(bytes);
	assert.equal(acceptance.schemaVersion, 1);
	assert.equal(acceptance.scope, "wit-owned-checked-records");
	assert.equal(acceptance.candidate, candidate);
	assert.equal(acceptance.producer.lane, "wit");
	assert.equal(acceptance.producer.producerCommit, candidate);
	const selected = {"artifact-zip": join(root, "artifact.zip")};
	for(const name of ["run", "job", "artifact"]) selected[name+"-json"] = join(root, name+".json");
	const [run, job, artifact] = await Promise.all(["run", "job", "artifact"].map(async name =>
		JSON.parse(await readFile(selected[name+"-json"]))));
	assertOwnedCandidateRun("wit", run, String(acceptance.hosted.runId), candidate);
	assertOwnedCandidateArtifact("wit", run, job, artifact);
	const hosted = await inspectCallbackSubtypeHostedArtifact(selected, {
		workflow: lane.workflow, jobName: lane.job, artifactPrefix: lane.prefix
	});
	assert.deepEqual(hosted.hostedRun, acceptance.hosted, "Wrong Actions attempt or uploaded bytes");
	assert.equal(job.runner_group_name, "GitHub Actions", "Require independent hosted builds");
	assert.ok(job.runner_name);
	assert.deepEqual(acceptance.producer.routes.map(row => row.route), ownedCheckedRecordHostedRoutes);
	const zip = await extractCallbackSubtypeHostedArtifact(selected["artifact-zip"]);
	try
	{
		const log = await readFile(join(zip.root, lane.ci, "acceptance.log"));
		assertWitCompileSteps(log, acceptance.producer.acceptanceLogSha256);
		const routes = [];
		for(const row of acceptance.producer.routes)
		{
			const handoff = lane.evidence + "/" + row.route + "/handoff";
			assert.equal(row.path, handoff);
			const {receipt,result} = await readVerifiedPackageSetReceipt({
				receiptPath: join(zip.root, lane.packaging, handoff, "package-set-receipt.json")
			});
			assert.equal(result.receiptSha256, row.receiptSha256);
			assert.equal(result.archives, row.archives);
			const archives = receipt.packages.flatMap(pkg => pkg.artifacts);
			assert.equal(archives.reduce((n, a) => n + a.bytes, 0), row.archiveBytes);
			routes.push({route: row.route, receiptSha256: result.receiptSha256, archives, checks: row.checks["wit-wasi"]});
		}
		const source = {
			runId: run.id, attempt: run.run_attempt, jobId: job.id
			, runner: job.runner_name, artifactId: artifact.id
			, zipSha256: hosted.hostedRun.artifact.sha256, acceptanceSha256: pin
		};
		return {candidate, source, routes};
	}
	finally
	{
		await rm(zip.root, {recursive: true, force: true});
	}
}

/**
 * Compare all four like-for-like routes, retaining both sets of values on any mismatch.
 *
 * @param first - Baseline authenticated build.
 * @param second - Independently dispatched and authenticated build.
 */
export function compareWitBuilds(first, second)
{
	assert.equal(first.candidate, second.candidate, "Cannot compare different commits");
	for(const field of ["runId", "jobId", "runner", "artifactId"])
		assert.notEqual(first.source[field], second.source[field], "Not two independent builds: "+field);
	for(const build of [first,second]) assert.deepEqual(build.routes.map(row => row.route), ownedCheckedRecordHostedRoutes);
	const routes = first.routes.map((left, i) => {
		const right = second.routes[i];
		const differences = ["receiptSha256", "archives", "checks"].filter(key => !isDeepStrictEqual(left[key],right[key]));
		return differences.length ? {route: left.route, differences, baseline: left, rebuild: right} : {...left, differences};
	});
	const status = routes.some(row => row.differences.length) ? "different" : "identical";
	return {
		schemaVersion: 1, scope: "wit-owned-checked-records-clean-builds"
		, candidate: first.candidate, status, builds: [first.source, second.source]
		, routes
	};
}

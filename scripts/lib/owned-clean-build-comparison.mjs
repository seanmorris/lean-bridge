/** @file Compare release bytes, not the logs and timestamps in their Actions ZIPs. */
import assert from "node:assert/strict";
import { readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { extractCallbackSubtypeHostedArtifact, inspectCallbackSubtypeHostedArtifact } from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import { ownedCheckedRecordHostedLanes, ownedCheckedRecordHostedRoutes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import { assertOwnedCandidateRun, assertOwnedCandidateArtifact, selectOwnedCandidateJob, languageCandidates, managedCandidates } from "./owned-candidate-origin.mjs";
import { perlAbis, perlCandidateChecks } from "./native-perl-candidate.mjs";

const requireProfile = profile => assert.ok(["wit","native","perl",...languageCandidates,...managedCandidates].includes(profile), "Unsupported comparison profile");

/**
 * Require the hosted compiler diagnostic once for each route, not just an archive upload.
 *
 * @param profile - Selected verifier lane.
 * @param log - Original acceptance TAP bound to the authenticated upload.
 * @param digest - Log identity from the successful installed verifier.
 */
export function assertCompileSteps(profile, log, digest)
{
	requireProfile(profile);
	assert.equal(sha256(log), digest, "Wrong acceptance log");
	const lines = log.toString("utf8").split(/\r?\n/u);
	for(const route of ownedCheckedRecordHostedRoutes)
	{
		const prefix = ownedCheckedRecordHostedLanes[profile].kind === "managed" ? profile + "/" : "";
		const marker = "# " + prefix + route + ": Compiling checked native Lean exports";
		assert.equal(lines.filter(line => line === marker).length, 1, "Expected one compilation for " + route);
		if(profile === "perl")
		{
			const prefix = "# " + route + ": Compiling XS for ";
			const abis = lines.filter(line => line.startsWith(prefix)).map(line =>
				line.slice(prefix.length).match(/(?:^|\/)\.toolchains\/perl\/([^/]+)\/bin\/perl$/u)?.[1]);
			assert.deepEqual(abis.toSorted(), perlAbis.toSorted(), "Expected XS compilation for each pinned Perl ABI: "+route);
		}
	}
}

/**
 * Reopen a successful verifier bundle using an independently retained acceptance hash.
 *
 * @param profile - Expected installed package lane.
 * @param candidate - Requested full Git commit.
 * @param directory - Output from the lane's candidate verifier.
 * @param pin - SHA-256 of the previously accepted receipt, from the evidence ledger.
 * @param inspect - Optional additional inspection of the verified package tree before cleanup.
 */
export async function readOwnedBuild(profile, candidate, directory, pin, inspect)
{
	requireProfile(profile);
	const lane = ownedCheckedRecordHostedLanes[profile];
	assert.match(candidate, /^[a-f0-9]{40}$/u);
	assert.match(pin, /^[a-f0-9]{64}$/u);
	const root = await realpath(directory), bytes = await readFile(join(root, "acceptance.json"));
	assert.equal(sha256(bytes), pin, "Acceptance receipt differs from its trusted digest");
	const acceptance = JSON.parse(bytes);
	assert.equal(acceptance.schemaVersion, 1);
	assert.equal(acceptance.scope, profile+"-owned-checked-records");
	assert.equal(acceptance.candidate, candidate);
	assert.equal(acceptance.producer.lane, profile);
	assert.equal(acceptance.producer.producerCommit, candidate);
	const selected = {"artifact-zip": join(root, "artifact.zip")};
	for(const name of ["run", "job", "artifact"]) selected[name+"-json"] = join(root, name+".json");
	const [run, job, artifact] = await Promise.all(["run", "job", "artifact"].map(async name =>
		JSON.parse(await readFile(selected[name+"-json"]))));
	assertOwnedCandidateRun(profile, run, String(acceptance.hosted.runId), candidate);
	assertOwnedCandidateArtifact(profile, run, job, artifact);
	const contract = {workflow: lane.workflow, jobName: lane.job, artifactPrefix: lane.prefix};
	if(profile !== "wit")
	{
		const jobs = await readFile(join(root,"attempt-jobs.json"));
		assert.equal(sha256(jobs), acceptance.attemptJobsSha256, "Wrong paired workflow jobs");
		assert.equal(selectOwnedCandidateJob(profile,JSON.parse(jobs),run),job.id);
		contract.conclusions = {run: run.conclusion, job: "success"};
	}
	const hosted = await inspectCallbackSubtypeHostedArtifact(selected, contract);
	assert.deepEqual(hosted.hostedRun, acceptance.hosted, "Wrong Actions attempt or uploaded bytes");
	assert.equal(job.runner_group_name, "GitHub Actions", "Require independent hosted builds");
	assert.ok(job.runner_name);
	assert.deepEqual(acceptance.producer.routes.map(row => row.route), ownedCheckedRecordHostedRoutes);
	const zip = await extractCallbackSubtypeHostedArtifact(selected["artifact-zip"]);
	try
	{
		const log = await readFile(join(zip.root, lane.ci, "acceptance.log"));
		assertCompileSteps(profile, log, acceptance.producer.acceptanceLogSha256);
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
			const checks = profile === "wit" ? row.checks["wit-wasi"] : profile === "perl" ? perlCandidateChecks(row) : row.checks;
			routes.push({route: row.route, receiptSha256: result.receiptSha256, archives, checks});
		}
		const source = {
			runId: run.id, attempt: run.run_attempt, jobId: job.id
			, runner: job.runner_name, artifactId: artifact.id
			, zipSha256: hosted.hostedRun.artifact.sha256, acceptanceSha256: pin
		};
		if(inspect) await inspect(join(zip.root,lane.packaging),acceptance);
		return {profile, candidate, source, routes};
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
export function compareOwnedBuilds(first, second)
{
	requireProfile(first.profile);
	assert.equal(first.profile, second.profile, "Cannot compare different profiles");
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
		schemaVersion: 1, scope: first.profile+"-owned-checked-records-clean-builds"
		, candidate: first.candidate, status, builds: [first.source, second.source]
		, routes
	};
}

/**
 * Read the two accepted bundles sequentially and write a new report; never overwrite evidence.
 *
 * @param profile - Expected package lane.
 * @param args - Commit, two directory/acceptance-hash pairs, and a new report path.
 */
export async function writeOwnedBuildComparison(profile, args)
{
	requireProfile(profile);
	assert.equal(args.length, 6, "Expected: <commit> <first-dir> <first-acceptance-sha256> <second-dir> <second-acceptance-sha256> <new-report>");
	const [commit, first, firstPin, second, secondPin, output] = args;
	assert.notEqual(firstPin, secondPin, "Supply receipts for two independent builds");
	const baseline = await readOwnedBuild(profile, commit, first, firstPin);
	const rebuild = await readOwnedBuild(profile, commit, second, secondPin);
	const report = compareOwnedBuilds(baseline, rebuild);
	await writeFile(output, canonicalJson(report), {flag: "wx"});
	console.log(report.status + ": " + output);
	return report.status === "identical" ? 0 : 1;
}

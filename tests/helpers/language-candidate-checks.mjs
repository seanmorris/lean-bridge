/** @file Exercise the three language jobs independently, including relocation and rebuilds. */
import assert from "node:assert/strict";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { assertOwnedCandidateRun, languageCandidates, selectOwnedCandidateJob } from "../../scripts/lib/owned-candidate-origin.mjs";
import { assertCompileSteps, compareOwnedBuilds } from "../../scripts/lib/owned-clean-build-comparison.mjs";
import { checkLanguageCandidateReport } from "../../scripts/lib/language-candidate.mjs";
import { ownedCheckedRecordHostedLanes as lanes, ownedCheckedRecordHostedRoutes as routes } from "./owned-checked-record-hosted-contracts.mjs";

const commit = "a".repeat(40), repo = {full_name: "seanmorris/lean-bridge"};
const run = {
	id: 1, run_attempt: 1, status: "completed", conclusion: "success"
	, head_sha: commit, path: lanes.python.workflow, event: "workflow_dispatch"
	, repository: repo, head_repository: repo
};
const jobs = languageCandidates.map((p,i) => ({
	id: i+2, run_id: run.id, run_attempt: 1, head_sha: commit, name: lanes[p].job
	, status: "completed", conclusion: "success"
}));
const list = items => ({total_count: items.length,jobs: items});
const info = {python: ["x.whl","Python 3.11.17"],ruby: ["x.gem","ruby 3.3.12 (test)"],rust: ["x.crate","rustc 1.90.0 (test)"]};

for(const [i,p] of languageCandidates.entries())
{
	test(p+": require exactly the three original jobs; never borrow a sibling's success", () => {
		assertOwnedCandidateRun(p,run,"1",commit);
		assert.equal(selectOwnedCandidateJob(p,list(jobs),run),jobs[i].id);
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.slice(0,2)),run));
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.map(j => ({...j,run_attempt: 2}))),run));
		const someFailed = {...run,conclusion: "failure"};
		const othersRed = jobs.map((j,k) => k===i ? j : {...j,conclusion: "failure"});
		assertOwnedCandidateRun(p,someFailed,"1",commit);
		assert.equal(selectOwnedCandidateJob(p,list(othersRed),someFailed),jobs[i].id);
		assert.throws(() => selectOwnedCandidateJob(p,list(othersRed),run));
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.map((j,k) => k===i ? {...j,conclusion: "failure"} : j)),someFailed));
		assert.throws(() => assertOwnedCandidateRun(p,{...run,path: lanes.native.workflow},"1",commit));
	});

	test(p+": compare relocated results and reassembled archive against the accepted package", () => {
		const [archive,version] = info[p], hash = "d".repeat(64);
		const rows = routes.map(route => ({route,checks: {[p]: 20}}));
		const reports = rows.map(({route}) => ({
			route, profiles: [p], versions: {[p]: version}
			, observations: {[p]: {relocatedChecks: 20,installation: {resolvedOffline: true}}}
			, reassembled: {[p]: {archive,sha256: hash}}
			, packageSetReceipt: {packages: [{artifacts: [{path: "archives/"+archive,sha256: hash}]}]}
		}));
		checkLanguageCandidateReport(p,{reports},rows);
		const checkChanged = change => {
			const bad = structuredClone(reports);
			change(bad[1]);
			assert.throws(() => checkLanguageCandidateReport(p,{reports: bad},rows));
		};
		checkChanged(r => r.observations[p].relocatedChecks--);
		checkChanged(r => { r.reassembled[p].sha256 = "f".repeat(64); });
		checkChanged(r => { r.versions[p] = "unspecified"; });
		if(p === "python") checkChanged(r => { r.observations.python.installation.resolvedOffline = false; });
	});

	test(p+": require a compiler invocation per route and a distinct successful reproduction", () => {
		const markers = routes.map(r => "# "+r+": Compiling checked native Lean exports");
		const log = Buffer.from(markers.join("\n"));
		assertCompileSteps(p,log,sha256(log));
		const partial = Buffer.from(markers.slice(1).join("\n"));
		assert.throws(() => assertCompileSteps(p,partial,sha256(partial)));
		const make = id => ({
			profile: p, candidate: commit
			, source: {runId: id, jobId: id+2, artifactId: id+4, runner: "host-"+id}
			, routes: routes.map(route => ({route,receiptSha256: commit,archives: ["x"],checks: {[p]: 12}}))
		});
		assert.equal(compareOwnedBuilds(make(1),make(2)).status,"identical");
		assert.throws(() => compareOwnedBuilds(make(1),make(1)));
		const other = make(2);
		other.routes[2].archives = ["y"];
		const diff = compareOwnedBuilds(make(1),other);
		assert.equal(diff.status,"different");
		assert.deepEqual(diff.routes[2].differences,["archives"]);
	});
}

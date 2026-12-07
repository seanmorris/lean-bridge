/** @file Check managed job provenance, relocated installed consumers and independent builds. */
import assert from "node:assert/strict";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { managedCandidates, selectOwnedCandidateJob } from "../../scripts/lib/owned-candidate-origin.mjs";
import { assertManagedCandidateRoute } from "../../scripts/lib/owned-candidate-replay.mjs";
import { assertCompileSteps, compareOwnedBuilds } from "../../scripts/lib/owned-clean-build-comparison.mjs";
import { ownedCheckedRecordHostedLanes as lanes, ownedCheckedRecordHostedRoutes as routes } from "./owned-checked-record-hosted-contracts.mjs";

const run = {id: 100,run_attempt: 1,head_sha: "c".repeat(40),conclusion: "success"};
const list = jobs => ({total_count: jobs.length,jobs});
const jobs = [...managedCandidates,"wit"].map((p,i) => ({
	name: lanes[p].job
	, id: i+2
	, run_id: run.id
	, run_attempt: 1
	, head_sha: run.head_sha
	, status: "completed"
	, conclusion: "success"
}));
const files = {dotnet: ["pkg.nupkg"],jvm: ["pkg.jar","pkg.pom"],php: ["pkg.zip"]};

for(const [i,p] of managedCandidates.entries())
{
	test(p+": authenticate the four-job dispatch without granting WIT or sibling credit", () => {
		assert.equal(selectOwnedCandidateJob(p,list(jobs),run),jobs[i].id);
		assert.throws(() => selectOwnedCandidateJob("wit",list(jobs),run));
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.slice(-1)),run));
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.with(i,{...jobs[i],run_attempt: 2})),run));
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.with(i,{...jobs[i],name: lanes["php-wasm"].job})),run));
		const failed = {...run,conclusion: "failure"};
		assert.throws(() => selectOwnedCandidateJob(p,list(jobs.with(i,{...jobs[i],conclusion: "failure"})),failed));
		assert.equal(selectOwnedCandidateJob(p,list(jobs.with(3,{...jobs[3],conclusion: "failure"})),failed),jobs[i].id);
	});

	test(p+": require every relocated consumer and every release file for the same route", () => {
		const hosts = lanes[p].profiles, route = "ordinary-result-only", hash = "a".repeat(64);
		const checks = Object.fromEntries(hosts.map(host => [host,4]));
		const row = {route,checks};
		const repeated = Object.fromEntries(hosts.map(host => [host,{checks: 4,stdout: "owned-checked-record-result-only-"+host+":4\n"}]));
		const entry = {route,repeated,reassembled: {packages: files[p].map(archive => ({archive,sha256: hash}))}};
		const artifacts = files[p].map(f => ({path: "archives/"+f,sha256: hash}));
		const receipt = {packages: [{artifacts}]};
		assertManagedCandidateRoute(p,entry,row,receipt);
		const host = hosts.at(-1);
		assert.throws(() => assertManagedCandidateRoute(p,{...entry,repeated: {...repeated,[host]: {...repeated[host],stdout: "ok"}}},row,receipt));
		const partial = {...checks}; delete partial[host];
		assert.throws(() => assertManagedCandidateRoute(p,entry,{route,checks: partial},receipt));
		assert.throws(() => assertManagedCandidateRoute(p,entry,{route,checks: {...checks,[host]: 3}},receipt));
		assert.throws(() => assertManagedCandidateRoute(p,entry,row,{packages: [{artifacts: artifacts.with(0,{...artifacts[0],sha256: "b".repeat(64)})}]}));
		if(p === "jvm") assert.throws(() => assertManagedCandidateRoute(p,{...entry,reassembled: {packages: entry.reassembled.packages.slice(0,1)}},
			row,{packages: [{artifacts: artifacts.slice(0,1)}]}));
	});

	test(p+": require four lane-specific compiler diagnostics and independent matching builds", () => {
		const log = Buffer.from(routes.map(r => "# "+p+"/"+r+": Compiling checked native Lean exports").join("\n"));
		assertCompileSteps(p,log,sha256(log));
		const wrong = Buffer.from(log.toString().replace(p+"/","wit/"));
		assert.throws(() => assertCompileSteps(p,wrong,sha256(wrong)));
		const checks = Object.fromEntries(lanes[p].profiles.map(host => [host,4]));
		const build = id => ({
			profile: p, candidate: run.head_sha
			, source: {runId: id,jobId: id,runner: "runner-"+id,artifactId: id}
			, routes: routes.map(route => ({route,receiptSha256: "a".repeat(64),archives: files[p],checks}))
		});
		assert.equal(compareOwnedBuilds(build(10),build(11)).status,"identical");
		assert.throws(() => compareOwnedBuilds(build(10),build(10)));
		const changed = build(11);
		changed.routes[1].archives = [];
		assert.deepEqual(compareOwnedBuilds(build(10),changed).routes[1].differences,["archives"]);
	});
}

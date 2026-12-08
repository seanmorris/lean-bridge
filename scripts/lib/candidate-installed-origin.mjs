/** @file Bind one installed suite to its host-specific checkout, verifier and original terminal job. */
import assert from "node:assert/strict";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const phpOrigin={verifier: "85b12e9d9a68070ddf6fa33b10035d242ac7fd01",run: 48046144023,job: 147407711247};
export const witOrigin={verifier: "31bb6605c2f8e20db4951368bc2340dd3603b5cf",run: 48047995329,job: 147414039821};
export const installedSuiteLanes={
	php: {host: "php",...phpOrigin,workflow: "candidate-php-corpus.yml",title: "Installed native PHP callbacks and compound values",setup: ["Check out the immutable candidate","Install pinned Lean and downstream PHP tools"],execution: "Build and execute the three original PHP suites twice",maxMiB: 180}
	, wit: {host: "wit",...witOrigin,workflow: "candidate-component-oracle.yml",title: "Installed Wasmtime callbacks and compound values",setup: ["Check out the immutable PR candidate separately","Install Lean, Composer and the pinned Wasmtime tools"],execution: "Run the original native WIT consumers twice",maxMiB: 200}
};

/**
 * A sibling's successful comparison is not evidence for this suite.
 *
 * @param lane - Explicitly pinned host workflow and original job identity.
 * @param suite - Selected callback or compound suite.
 * @param run - Actions run.
 * @param job - Original job.
 * @param a - Current original artifact metadata.
 */
export function checkInstalledSuiteOrigin(lane,suite,run,job,a)
{
	assert.ok(["callables","compounds","structured-callables"].some(s=>suite===lane.host+"-"+s)); const {verifier}=lane,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha],[lane.run,lane.job,verifier,verifier]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
	assert.deepEqual([run.path,run.event,run.head_branch],[".github/workflows/"+lane.workflow,"create","ci/vo1224-"+lane.host+"-corpus/"+verifier]);
	assert.deepEqual([job.run_id,run.run_attempt,job.run_attempt,job.name],[run.id,1,1,lane.title]);
	assert.ok(job.labels.includes("ubuntu-24.04")); assert.deepEqual([run.status,job.status],["completed","completed"]);
	assert.ok(["success","failure"].includes(run.conclusion)); assert.equal(job.conclusion,run.conclusion);
	const step=name=>job.steps.filter(s=>s.name===name).map(s=>s.conclusion);
	for(const name of [...lane.setup,"Retain "+suite+" originals"]) assert.deepEqual(step(name),["success"]);
	assert.deepEqual(step(lane.execution),[run.conclusion]);
	assert.equal(a.name,"candidate-"+suite+"-"+corpusCandidate+"-"+verifier);
	assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[run.id,verifier,false]); assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(Number.isSafeInteger(a.id) && a.id>0 && Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=lane.maxMiB*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}

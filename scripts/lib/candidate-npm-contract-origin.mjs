/** @file Scope a nullable or optional receipt to its own successful producer and original Actions upload. */
import assert from "node:assert/strict";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const npmContractVerifier="2f8b353664d03976ae5acb7e64b24010db8589cb";
export const contractSteps={"host-null": "Check installed HostNull on two clean builds","optional-parameter": "Check installed optional arguments on two clean builds"};
export const npmCheckedVerifier="2cab4794d52040e95fbcb9f6f94e3da12ca60b22";
export const npmCheckedRun=48087342811,npmCheckedJob=147551311924;
export const checkedSteps={"callback-subtype": "Check callback-subtype in five installed npm hosts","callback-checked-record": "Check callback-checked-record in five installed npm hosts"};

/**
 * A successful sibling may survive a red overall run, but never a missing
 * comparison, wrong checkout, skipped execution or unrelated upload.
 *
 * @param suite - Exact semantic fixture.
 * @param run - Current GitHub run metadata.
 * @param job - Only running producer job in this workflow.
 * @param artifact - Current API metadata for the selected original.
 */
export function checkNpmContractOrigin(suite,run,job,artifact)
{
	const checked=Object.hasOwn(checkedSteps,suite);assert.ok(checked || Object.hasOwn(contractSteps,suite));
	const repo="seanmorris/lean-bridge",v=checked ? npmCheckedVerifier : npmContractVerifier;
	if(checked) assert.deepEqual([run.id,job.id],[npmCheckedRun,npmCheckedJob]);
	assert.ok(Number.isSafeInteger(run.id) && run.id>0 && Number.isSafeInteger(job.id) && job.id>0 && Number.isSafeInteger(artifact.id) && artifact.id>0);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path,run.event],[repo,repo,".github/workflows/candidate-npm-corpus.yml","create"]);
	assert.deepEqual([run.head_sha,run.head_branch,job.head_sha,job.run_id],[v,"ci/vo1224-npm-"+(checked ? "checked" : "contracts")+"/"+v,v,run.id]);
	assert.deepEqual([run.status,run.run_attempt,job.status,job.run_attempt,job.conclusion],["completed",1,"completed",1,run.conclusion]);assert.ok(["success","failure"].includes(run.conclusion));
	assert.equal(job.name,checked ? "Installed Subtype and checked-record callbacks in five npm hosts" : "Installed nullable values and optional arguments in five npm hosts");assert.ok(job.labels.includes("ubuntu-24.04"));
	for(const name of ["Check out verifier without retained packages","Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once",...checked ? ["Identify installed tooling for the checked npm suites",checkedSteps[suite]] : [contractSteps[suite]],"Retain "+suite+" originals"])
		assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>s.conclusion),["success"],name);
	assert.deepEqual([artifact.name,artifact.workflow_run.id,artifact.workflow_run.head_sha,artifact.expired],["candidate-"+(checked ? "npm-" : "")+suite+"-"+corpusCandidate+"-"+v,run.id,v,false]);
	assert.match(artifact.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(artifact.size_in_bytes) && artifact.size_in_bytes>0 && artifact.size_in_bytes<=100*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(artifact.created_at) && Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
}

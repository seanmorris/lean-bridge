/** @file Bind a direct-signature artifact to the one approved producer and successful hosted execution. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const dependentVerifier="65a685589ef8bc36b78b147afc7fc9bb3c1730e1";
/**
 * Reject another tag, a record suite, a retry, or a partially successful job.
 *
 * @param run - Original workflow run.
 * @param job - Only job in the original attempt.
 * @param artifact - API record for the original retained upload.
 */
export function checkDependentOrigin(run,job,artifact)
{
	const v=dependentVerifier,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path,run.event],[repo,repo,".github/workflows/candidate-npm-corpus.yml","create"]);
	assert.deepEqual([run.head_sha,run.head_branch,job.head_sha,job.run_id],[v,"ci/vo1224-npm-direct-dependent/"+v,v,run.id]);
	assert.deepEqual([run.status,run.conclusion,run.run_attempt,job.status,job.conclusion,job.run_attempt],["completed","success",1,"completed","success",1]);
	assert.equal(job.name,"Installed dependent two-argument signature in five npm hosts");assert.ok(job.labels.includes("ubuntu-24.04"));
	for(const name of ["Check out verifier without retained packages","Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once","Build and execute the direct dependent signature","Retain direct dependent package pairs and observed calls"])
		assert.deepEqual(job.steps.filter(x=>x.name===name).map(x=>x.conclusion),["success"],name);
	assert.deepEqual([artifact.name,artifact.workflow_run.id,artifact.workflow_run.head_sha,artifact.expired],["candidate-npm-direct-dependent-"+corpusCandidate+"-"+v,run.id,v,false]);
	assert.ok([run.id,job.id,artifact.id,artifact.size_in_bytes].every(x=>Number.isSafeInteger(x)&&x>0));
	assert.ok(artifact.size_in_bytes<=100*1024**2);assert.match(artifact.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok(Date.parse(job.started_at)<=Date.parse(artifact.created_at) && Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
}

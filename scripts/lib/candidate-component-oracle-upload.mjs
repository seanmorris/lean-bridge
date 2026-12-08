/** @file Select a single original PHP/WIT oracle upload without accepting evidence from a sibling. */
import assert from "node:assert/strict";
import { corpusApi } from "./candidate-corpus-upload.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { oracleLibraries,oracleRoutes } from "./candidate-oracle-handoff.mjs";

export const componentOracleVerifier="2e222c54c5d2fd415cc13a46694a4704c605a7c9";

/**
 * A partial run can provide one intact upload. Its own terminal comparison is
 * still mandatory when the reader replays the original bytes.
 *
 * @param lib - Source library under review.
 * @param route - Author path.
 * @param run - Live Actions run.
 * @param job - The single producing job.
 * @param a - Original selected upload ID and API digest.
 */
export function checkComponentOracleOrigin(lib,route,run,job,a)
{
	assert.ok(oracleLibraries.includes(lib) && oracleRoutes.includes(route)); const key=lib+"-"+route,sha=componentOracleVerifier;
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name],["seanmorris/lean-bridge","seanmorris/lean-bridge"]);
	assert.deepEqual([run.head_sha,job.head_sha,run.event,run.head_branch],[sha,sha,"create","ci/vo1224-component-oracle/"+sha]);
	assert.equal(run.path,".github/workflows/candidate-component-oracle.yml"); assert.equal(job.run_id,run.id);
	assert.deepEqual([run.run_attempt,job.run_attempt,run.status,job.status],[1,1,"completed","completed"]);
	assert.ok(["success","failure"].includes(run.conclusion)); assert.equal(job.conclusion,run.conclusion);
	assert.equal(job.name,"Installed Composer and WIT packages against the common Lean oracle"); assert.ok(job.labels.includes("ubuntu-24.04"));
	const step=name=>job.steps.filter(s=>s.name===name).map(s=>s.conclusion);
	for(const name of ["Check out the immutable PR candidate separately","Install Lean, Composer and the pinned Wasmtime tools","Retain "+key+" originals"])
		assert.deepEqual(step(name),["success"]);
	assert.deepEqual(step("Build and run all four independent oracle selections"),[run.conclusion]);
	assert.equal(a.name,"candidate-component-oracle-"+key+"-"+corpusCandidate+"-"+sha);
	assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[run.id,sha,false]);
	assert.ok(Number.isSafeInteger(a.id) && a.id>0); assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}

/**
 * Resolve the original selection through the Actions API, including its terminal job log.
 *
 * @param id - Original hosted run number.
 * @param lib - Source library.
 * @param route - Author path.
 */
export function fetchComponentOracleUpload(id,lib,route)
{
	assert.match(id,/^[1-9]\d*$/u); const api=p=>JSON.parse(corpusApi(p));
	const run=api("runs/"+id); assert.equal(String(run.id),id); assert.equal(run.status,"completed");
	const jobs=api("runs/"+id+"/attempts/1/jobs?per_page=100"); assert.equal(jobs.total_count,1); assert.equal(jobs.jobs.length,1);
	const job=api("jobs/"+jobs.jobs[0].id),items=api("runs/"+id+"/artifacts?per_page=100");
	assert.equal(items.total_count,items.artifacts.length); assert.ok(items.total_count<=4);
	const chosen=items.artifacts.filter(a=>a.name==="candidate-component-oracle-"+lib+"-"+route+"-"+corpusCandidate+"-"+componentOracleVerifier);
	assert.equal(chosen.length,1); const a=api("artifacts/"+chosen[0].id); assert.equal(a.id,chosen[0].id);
	checkComponentOracleOrigin(lib,route,run,job,a); return {run,job,a,log: corpusApi("jobs/"+job.id+"/logs")};
}

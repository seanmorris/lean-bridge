/** @file Authenticate the original tag, comparison and upload for an installed alias or List suite. */
import assert from "node:assert/strict";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {nativeContainerFieldSuites} from "./candidate-native-container-fields.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
export const containerOrigin={verifier:"88055fa31436bc2ff4bd280a5cc59fe220b9bc93",run:48237201040,job:148075112066};
export const containerUpload=suite=>"candidate-"+suite+"-fields-"+corpusCandidate+"-"+containerOrigin.verifier;
export function checkNativeContainerOrigin(suite,run,job,a,events)
{
	assert.ok(Object.hasOwn(nativeContainerFieldSuites,suite));const v=containerOrigin.verifier,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,job.id,job.run_id,run.head_sha,job.head_sha],[containerOrigin.run,containerOrigin.job,run.id,v,v]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path,run.event,run.head_branch],[repo,repo,".github/workflows/candidate-native-container-fields.yml","create","ci/vo1224-native-container-fields/"+v]);
	assert.deepEqual([run.status,job.status,run.run_attempt,job.run_attempt],["completed","completed",1,1]);
	assert.ok(["success","failure"].includes(run.conclusion));assert.equal(job.conclusion,run.conclusion);
	assert.equal(job.name,"Installed C and C++ alias and List record members");assert.ok(job.labels.includes("ubuntu-24.04"));
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	const step=n=>job.steps.filter(s=>s.name===n).map(s=>s.conclusion);
	for(const n of ["Check out the verifier","Check out the immutable candidate","Install the pinned Lean toolchain and native compilers","Check the field contracts before compiling the candidate","Retain both "+suite.slice(7)+" builds and original installed clients"])assert.deepEqual(step(n),["success"],n);
	assert.deepEqual(step("Build and exercise both alias and List releases twice"),[run.conclusion]);
	assert.deepEqual([a.name,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[containerUpload(suite),run.id,v,false]);
	assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=280*2**20);
	assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
	checkUploadEvent(events,a);
}
export function checkNativeContainerComparison(events,suite,comparison)
{
	assert.ok(Object.hasOwn(nativeContainerFieldSuites,suite));assert.match(comparison,/^[0-9a-f]{64}$/u);
	assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+comparison]);
}

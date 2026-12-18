/** @file Authenticate the original tag, comparison and upload for an installed alias or List suite. */
import assert from "node:assert/strict";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {nativeContainerFieldSuites} from "./candidate-native-container-fields.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
export const containerOrigin={verifier: "88055fa31436bc2ff4bd280a5cc59fe220b9bc93",run: 48237201040,job: 148075112066};
export const phpContainerOrigin={verifier: "34434595e99d74db90b8e3102b170fc2cac9164e",run: 48238784709,job: 148080414351};
const plan=suite=>{
	if(Object.hasOwn(nativeContainerFieldSuites,suite))return {lane: containerOrigin,key: "native",name: "Installed C and C++ alias and List record members",setup: "Install the pinned Lean toolchain and native compilers",build: "Build and exercise both alias and List releases twice",maxMiB: 280};
	assert.ok(["php-aliases","php-variants"].includes(suite));return {lane: phpContainerOrigin,key: "php",name: "Installed PHP alias, variant and List record members",setup: "Install the pinned Lean toolchain and downstream Composer tools",build: "Build and exercise both alias and variant releases twice",maxMiB: 170};
};
/**
 * Select the retained upload for this container suite.
 *
 * @param suite - Selected application or signature suite.
 */
export const containerUpload=suite=>"candidate-"+suite+"-fields-"+corpusCandidate+"-"+plan(suite).lane.verifier;
/**
 * Check the hosted container job and artifact identities.
 *
 * @param suite - Selected application or signature suite.
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 * @param a - Archive metadata for the selected upload.
 * @param events - Ordered events from the hosted job.
 */
export function checkContainerOrigin(suite,run,job,a,events)
{
	const {lane,key,name,setup,build,maxMiB}=plan(suite),v=lane.verifier,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,job.id,job.run_id,run.head_sha,job.head_sha],[lane.run,lane.job,run.id,v,v]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path,run.event,run.head_branch],[repo,repo,".github/workflows/candidate-"+key+"-container-fields.yml","create","ci/vo1224-"+key+"-container-fields/"+v]);
	assert.deepEqual([run.status,job.status,run.run_attempt,job.run_attempt],["completed","completed",1,1]);
	assert.ok(["success","failure"].includes(run.conclusion));assert.equal(job.conclusion,run.conclusion);
	assert.equal(job.name,name);assert.ok(job.labels.includes("ubuntu-24.04"));
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	const step=n=>job.steps.filter(s=>s.name===n).map(s=>s.conclusion);
	for(const n of ["Check out the verifier","Check out the immutable candidate",setup,"Check the field contracts before compiling the candidate","Retain both "+suite.slice(key.length+1)+" builds and original installed clients"])assert.deepEqual(step(n),["success"],n);
	assert.deepEqual(step(build),[run.conclusion]);
	assert.deepEqual([a.name,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[containerUpload(suite),run.id,v,false]);
	assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=maxMiB*2**20);
	assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
	checkUploadEvent(events,a);
}
/**
 * Match the recorded container comparison to the terminal log.
 *
 * @param events - Ordered events from the hosted job.
 * @param suite - Selected application or signature suite.
 * @param comparison - Digest of the verified comparison.
 */
export function checkContainerComparison(events,suite,comparison)
{
	plan(suite);assert.match(comparison,/^[0-9a-f]{64}$/u);
	assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+comparison]);
}

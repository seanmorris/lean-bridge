/** @file Authenticate each separately uploaded producer on its immutable first attempt. */
import assert from "node:assert/strict";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedSyncGapProducer="2656eaf93a38a30d7679aeef1153984e64489edb";
export const repairedCursorProducer="99587f34e01694c6e6ea6b597db2f8e3622f6c7e";
export const repairedSyncGapJob={run: 48993220268,job: 150692326387};
const shared={run: 48191923111,job: 147921725425,verifier: "697cab5287f7f327ecc9274177b119bfd60861d1",workflow: "candidate-npm-sync-gaps.yml",tag: "npm-sync-gaps",title: "Share one Wasm toolchain across the Pulls, Gauge and Inspector builds",setup: ["Verify the two independent author routes and install pinned compiler tools","Build the pinned ordinary Wasm runtime once"]};
export const gapOrigins={
	Pulls: {...shared,suite: "npm-pulls",compile: "Compile both Pulls author routes twice",upload: "Retain both pairs of exact Pulls archives"}
	, Gauge: {...shared,suite: "npm-gauge",compile: "Compile both Gauge author routes and the independent Inspector twice",upload: "Retain Gauge and peer archives"}
	, Workshop: {run: 48192257573,job: 147922843165,verifier: "7822a11a4c359465ad88681e211ecdeb14f18c42",workflow: "candidate-npm-async-gap.yml",tag: "npm-async-gap",title: "Build both original asynchronous Workshop cursor releases twice",setup: ["Verify the independent cursor author inputs and install the pinned tooling","Prepare the locked pthread compiler and shared runtime once"],suite: "npm-workshop-cursor",compile: "Compile both cursor author routes twice",upload: "Retain both pairs of exact Workshop cursor archives"}
};
/**
 * Authenticate one package-producing step. A failing independent sibling can never qualify or invalidate its completed upload.
 *
 * @param module - The selected package, not the arbitrary name of an artifact.
 * @param repaired - Optional first-attempt run and job for the immutable repaired producer.
 */
export function originalNpmGapRelease(module,repaired=null)
{
	const p={...gapOrigins[module]};assert.ok(p.suite);let product=corpusCandidate;
	if(repaired)
	{
		const cursor=module==="Workshop";assert.ok([repaired.run,repaired.job].every(n=>Number.isSafeInteger(n)&&n>0));
		if(cursor)p.setup=[...p.setup,"Verify pending cursor cancellation and backpressure in five installed hosts"];
		else assert.deepEqual(repaired,repairedSyncGapJob);
		Object.assign(p,{run: repaired.run,job: repaired.job,verifier: cursor?repairedCursorProducer:repairedSyncGapProducer,tag: cursor?"repaired-npm-async-gap":"repaired-npm-sync-gaps"});product=workshopPackageProduct;
	}
	const api=k=>JSON.parse(corpusApi(k)),run=api("runs/"+p.run),job=singleAttemptJob(api,run);
	const repo="seanmorris/lean-bridge";assert.deepEqual([run.id,run.repository.full_name,run.head_repository.full_name,run.head_sha,run.head_branch,run.event,run.path],[p.run,repo,repo,p.verifier,"ci/vo1224-"+p.tag+"/"+p.verifier,"create",".github/workflows/"+p.workflow]);
	assert.deepEqual([job.id,job.head_sha,job.name,job.conclusion],[p.job,p.verifier,p.title,run.conclusion]);assert.ok(job.labels.includes("ubuntu-24.04"));
	const status=name=>job.steps.filter(s=>s.name===name).map(s=>s.conclusion);
	for(const name of [...p.setup,p.compile,p.upload]) assert.deepEqual(status(name),["success"]);
	if(repaired)assert.deepEqual([run.conclusion,job.runner_group_name],["success","GitHub Actions"]);
	if(run.conclusion!=="success")
	{
		assert.equal(run.conclusion,"failure");const sibling=module==="Pulls"?gapOrigins.Gauge:gapOrigins.Pulls;
		assert.equal(sibling.run,run.id);assert.ok([sibling.compile,sibling.upload].some(k=>status(k).includes("failure")));
	}
	const name="candidate-"+p.suite+"-"+product+"-"+p.verifier,list=api("runs/"+p.run+"/artifacts?per_page=100");
	if(repaired)assert.deepEqual(list.artifacts.map(a=>a.name).sort(),(module==="Workshop"?["npm-workshop-cursor"]:["npm-gauge","npm-pulls"]).map(n=>"candidate-"+n+"-"+product+"-"+p.verifier));
	assert.equal(list.artifacts.length,list.total_count);const matches=list.artifacts.filter(a=>a.name===name);assert.equal(matches.length,1);
	const a=api("artifacts/"+matches[0].id);assert.deepEqual([a.name,a.id,a.digest,a.size_in_bytes,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[name,matches[0].id,matches[0].digest,matches[0].size_in_bytes,run.id,p.verifier,false]);
	if(repaired)assert.deepEqual([a.workflow_run.repository_id,a.workflow_run.head_repository_id,a.workflow_run.head_branch],[run.repository.id,run.repository.id,run.head_branch]);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));assert.ok(a.size_in_bytes>0 && a.size_in_bytes<=64*1024**2);
	const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);return {a,job,log,events};
}

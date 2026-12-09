/** A failed sibling is not evidence; require a complete successful suite within the original serial job. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {checkTrialBatches} from "./candidate-trial-origin.mjs";

const repo="seanmorris/lean-bridge",all=["defaults","dependent","specializations"];
export const zendSignatureProducer={run:48297100282,job:148279315688,verifier:"cd6351819d1f011740fff2c4401a685fa2821ea0"};
const defaultsRetry={run:48301357971,job:148294196127,verifier:"35c665669265abff3f39d147b083405b53131bb4",tag:"ci/vo1224-zend-signatures-defaults/",attempted:["defaults"]};
export const zendProducerFor=id=>{assert.ok(all.includes(id));return id==="defaults"?defaultsRetry:zendSignatureProducer;};
const runStep=id=>"Run both clean "+id+" builds in Node and Chromium",uploadStep=(id,route)=>"Retain "+id+" "+route+" releases and both original installations";
export function checkZendSignatureSteps(job,id,attempted=all){
	assert.ok(attempted.includes(id));const outcome=name=>{const matching=job.steps.filter(s=>s.name===name);assert.equal(matching.length,1,name);assert.equal(matching[0].status,"completed");return matching[0].conclusion;};
	for(const name of ["Check out verifier","Check out the immutable candidate","Check frozen signature inputs and install build prerequisites","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available","Verify that the shared PHP-Wasm runtime is ready"])assert.equal(outcome(name),"success",name);
	const cold=outcome("Check out the exact Lean runtime sources for a cold build");assert.ok(["success","skipped"].includes(cold));assert.equal(outcome("Build the pinned shared wasm32 runtime when not restored"),cold);
	const successes=[],failures=[];for(const s of all){
		const state=outcome(runStep(s));if(!attempted.includes(s)){assert.equal(state,"skipped");}
		else if(state==="success")successes.push(s);else{assert.equal(state,"failure");failures.push(runStep(s));}
		for(const route of routes)assert.equal(outcome(uploadStep(s,route)),state==="success"?"success":"skipped");
	}
	assert.ok(successes.includes(id),"Cannot credit a failed or skipped suite: "+id);
	assert.deepEqual(job.steps.filter(s=>s.conclusion==="failure").map(s=>s.name),failures);
	assert.equal(job.conclusion,failures.length?"failure":"success");return successes;
}
export function fetchZendSignatureOrigin(id,producer=zendProducerFor(id)){
	const {run:r,job:j,verifier}=producer,api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+r),job=singleAttemptJob(api,run);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.event,run.path,run.head_branch],[repo,repo,"create",".github/workflows/candidate-zend-signatures.yml",(producer.tag??"ci/vo1224-zend-signatures/")+verifier]);
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha,run.conclusion],[r,j,verifier,verifier,job.conclusion]);
	assert.equal(job.name,"Install wasm32 PHP signature releases in Node and Chromium");assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name&&job.labels.includes("ubuntu-24.04"));
	const successes=checkZendSignatureSteps(job,id,producer.attempted);
	const log=corpusApi("jobs/"+j+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	const {series:builds,comparison}=checkTrialBatches(events,routes,{[id]:{start:"clean Zend "+id+" build and installed signature callers",finish:"Verified Zend "+id+" signature routes: "}});
	const uploads={},page=api("runs/"+r+"/artifacts?per_page=100"),expected=successes.flatMap(s=>routes.map(route=>"zend-signature-"+s+"-"+route+"-"+verifier)).sort();
	assert.equal(page.total_count,expected.length);assert.deepEqual(page.artifacts.map(a=>a.name).sort(),expected);assert.equal(new Set(page.artifacts.map(a=>a.id)).size,expected.length);
	for(const route of routes){
		const name="zend-signature-"+id+"-"+route+"-"+verifier,listed=page.artifacts.find(a=>a.name===name);const a=api("artifacts/"+listed.id);
		assert.deepEqual([a.id,a.name,a.digest,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[listed.id,name,listed.digest,r,verifier,false]);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=128*2**20);
		const step=job.steps.find(s=>s.name===uploadStep(id,route));assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
		assert.ok(step.number>job.steps.find(s=>s.name===runStep(id)).number);checkUploadEvent(events,a);uploads[route]=a;
	}
	return {hosted:{run:r,job:j,attempt:1},builds,comparison,uploads,log:sha256(log)};
}

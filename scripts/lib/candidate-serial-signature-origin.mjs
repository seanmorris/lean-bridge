/** @file A failed sibling is not evidence; require a complete successful suite within the original serial job. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {checkTrialBatches} from "./candidate-trial-origin.mjs";

const repo="seanmorris/lean-bridge",all=["defaults","dependent","specializations"];
/**
 * Require the original signature workflow steps in their recorded order.
 *
 * @param job - Hosted job metadata.
 * @param id - Identifier of the selected test suite.
 * @param spec - Producer settings for this suite.
 * @param attempted - Recorded workflow attempts and outcomes.
 */
export function checkSignatureSteps(job,id,spec,attempted=all)
{
	const {runStep,uploadStep}=spec;
	assert.ok(attempted.includes(id));const outcome=name=>{const matching=job.steps.filter(s=>s.name===name);assert.equal(matching.length,1,name);assert.equal(matching[0].status,"completed");return matching[0].conclusion;};
	for(const name of spec.setup)assert.equal(outcome(name),"success",name);
	spec.conditionalSetup?.(outcome);
	const successes=[],failures=[];for(const s of all)
	{
		const state=outcome(runStep(s));if(!attempted.includes(s))
		{assert.equal(state,"skipped");}
		else if(state==="success")successes.push(s);else
		{assert.equal(state,"failure");failures.push(runStep(s));}
		for(const route of routes)assert.equal(outcome(uploadStep(s,route)),state==="success"?"success":"skipped");
	}
	assert.ok(successes.includes(id),"Cannot credit a failed or skipped suite: "+id);
	assert.deepEqual(job.steps.filter(s=>s.conclusion==="failure").map(s=>s.name),failures);
	assert.equal(job.conclusion,failures.length?"failure":"success");return successes;
}
/**
 * Resolve the producer job and upload for a signature suite.
 *
 * @param id - Identifier of the selected test suite.
 * @param producer - Verified producer receipt.
 * @param spec - Producer settings for this suite.
 */
export function fetchSignatureOrigin(id,producer,spec)
{
	const {runStep,uploadStep}=spec;
	const {run: r,job: j,verifier}=producer,api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+r),job=singleAttemptJob(api,run);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.event,run.path,run.head_branch],[repo,repo,"create",".github/workflows/"+spec.workflow,producer.tag+verifier]);
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha,run.conclusion],[r,j,verifier,verifier,job.conclusion]);
	assert.equal(job.name,spec.jobName);assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name&&job.labels.includes("ubuntu-24.04"));
	const successes=checkSignatureSteps(job,id,spec,producer.attempted);
	const log=corpusApi("jobs/"+j+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	const {series: builds,comparison}=checkTrialBatches(events,routes,{[id]: {start: "clean "+spec.label+" "+id+" build and installed signature callers",finish: "Verified "+spec.label+" "+id+" signature routes: "}});
	const uploads={},page=api("runs/"+r+"/artifacts?per_page=100"),expected=successes.flatMap(s=>routes.map(route=>spec.uploadPrefix+s+"-"+route+"-"+verifier)).sort();
	assert.equal(page.total_count,expected.length);assert.deepEqual(page.artifacts.map(a=>a.name).sort(),expected);assert.equal(new Set(page.artifacts.map(a=>a.id)).size,expected.length);
	for(const route of routes)
	{
		const name=spec.uploadPrefix+id+"-"+route+"-"+verifier,listed=page.artifacts.find(a=>a.name===name);const a=api("artifacts/"+listed.id);
		assert.deepEqual([a.id,a.name,a.digest,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[listed.id,name,listed.digest,r,verifier,false]);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=spec.maxMiB*2**20);
		const step=job.steps.find(s=>s.name===uploadStep(id,route));assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
		assert.ok(step.number>job.steps.find(s=>s.name===runStep(id)).number);checkUploadEvent(events,a);uploads[route]=a;
	}
	return {hosted: {run: r,job: j,attempt: 1},builds,comparison,uploads,log: sha256(log)};
}

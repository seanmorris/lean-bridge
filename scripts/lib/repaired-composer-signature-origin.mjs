/** @file Authenticate a terminal suite and both uploads independently of other suites in the same job. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {singleAttemptJob,checkUploadEvent} from "./candidate-actions-upload.mjs";
import {checkTrialBatches} from "./candidate-trial-origin.mjs";
import {composerHostSpec} from "./candidate-composer-signature-replay.mjs";
export const repairedComposerSignatureVerifier="37bdebfb4c3f11dd52f69acb0d5c135cbe599ee2";
/**
 * Resolve the Composer signature upload from the producing workflow job.
 *
 * @param suite - Selected application or signature suite.
 * @param runId - Workflow run identifier.
 * @param jobId - Job identifier within the workflow.
 * @param api - Read hosted metadata for the selected revision.
 */
export function repairedComposerSignatureOrigin(suite,runId,jobId,api=corpusApi)
{
	const {groups,batches,title,workflow}=composerHostSpec;assert.ok(Object.hasOwn(batches,suite));assert.ok([runId,jobId].every(n=>Number.isSafeInteger(n)&&n>0));
	const verifier=repairedComposerSignatureVerifier,ref="ci/vo1224-repaired-composer-signatures/"+verifier,repo="seanmorris/lean-bridge",get=p=>JSON.parse(api(p));
	const run=get("runs/"+runId),job=singleAttemptJob(get,run);
	assert.deepEqual([run.id,run.event,run.head_sha,run.head_branch,run.path,run.repository.full_name,run.head_repository.full_name],
		[runId,"create",verifier,ref,".github/workflows/"+workflow,repo,repo]);
	assert.deepEqual([job.id,job.head_sha,job.name,job.runner_group_name,job.conclusion],[jobId,verifier,title,"GitHub Actions",run.conclusion]);
	assert.ok(["success","failure"].includes(job.conclusion)&&job.labels.includes("ubuntu-24.04"));
	let step=0;for(const name of ["Check out the verifier","Check out the immutable candidate","Install pinned Lean and PHP 8.3 CLI tools","Install and run "+suite+" Composer callers",...groups.map(r=>"Retain "+suite+" "+r+" Composer evidence")])
	{
		const hits=job.steps.filter(s=>s.name===name);assert.equal(hits.length,1,name);assert.equal(hits[0].conclusion,"success",name);assert.ok(hits[0].number>step);step=hits[0].number;
	}
	const log=api("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
	const {comparison,series}=checkTrialBatches(events,groups,{[suite]: batches[suite]});
	const prefix="Repaired Composer "+suite+" cold builds and installed clients ",matches=events.filter(e=>e.startsWith(prefix));assert.equal(matches.length,1);
	const check=matches[0].slice(prefix.length);assert.match(check,/^[a-f0-9]{64}$/u);
	const page=get("runs/"+runId+"/artifacts?per_page=100");assert.equal(page.total_count,page.artifacts.length);assert.ok(page.total_count>=2&&page.total_count<=6);
	const uploads={},pins={};
	for(const route of groups)
	{
		const name="composer-signatures-"+suite+"-"+route+"-"+workshopPackageProduct+"-"+verifier,found=page.artifacts.filter(a=>a.name===name);assert.equal(found.length,1);
		const id=found[0].id,a=get("artifacts/"+id);
		assert.deepEqual([a.id,a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
			[id,name,false,runId,verifier,ref,run.repository.id,run.repository.id]);
		assert.ok(Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=140*2**20);
		assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
		checkUploadEvent(events,a);uploads[route]=a;pins[route]={upload: id,bytes: a.size_in_bytes,digest: a.digest};
	}
	return {uploads,hosted: {run: runId,job: jobId,attempt: 1,uploads: pins,log: sha256(log)},check,groups: comparison[suite],trials: series[suite]};
}

/** @file Start the independent consumer after its own upload; only terminal authenticated evidence may be written. */
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {installedArtifactName} from "./candidate-installed-origin.mjs";
import {npmExchangeOriginal} from "./successor-npm-exchange-origin.mjs";

const identity=a=>[a.id,a.name,a.digest,a.size_in_bytes,a.created_at,a.expired,a.workflow_run];
/**
 * Check which bytes may be executed early. This never approves coverage or substitutes for terminal logs.
 *
 * @param lane - Pinned product, verifier, original run/job and expected steps.
 * @param run - Run observed directly from GitHub.
 * @param job - Original job observed directly from GitHub.
 * @param page - Current run artifact list.
 */
export function retainedSuiteUpload(lane,run,job,page)
{
	const repo="seanmorris/lean-bridge",branch="ci/vo1224-"+lane.tag+"/"+lane.verifier;
	assert.equal(lane.independentSuite,true);
	assert.deepEqual([run.id,run.run_attempt,run.event,run.head_sha,run.head_branch,run.path],[lane.run,1,"create",lane.verifier,branch,".github/workflows/"+lane.workflow]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.head_repository.id],[repo,repo,run.repository.id]);assert.ok(Number.isSafeInteger(run.repository.id)&&run.repository.id>0);
	assert.deepEqual([job.id,job.run_id,job.run_attempt,job.head_sha,job.name,job.runner_group_name],[lane.job,lane.run,1,lane.verifier,lane.title,"GitHub Actions"]);
	assert.ok(job.labels.includes("ubuntu-24.04"));assert.ok([run.status,job.status].every(status=>["in_progress","completed"].includes(status)));
	const steps=[...lane.setup,lane.execution,lane.uploadStep].map(name=>{
		const hits=job.steps.filter(s=>s.name===name);assert.equal(hits.length,1);const [step]=hits;assert.deepEqual([step.status,step.conclusion],["completed","success"]);return step.number;
	});
	assert.ok(steps.every((n,i)=>Number.isSafeInteger(n)&&n>(i?steps[i-1]:0)));
	assert.equal(page.total_count,page.artifacts.length);const matches=page.artifacts.filter(a=>a.name===installedArtifactName(lane,lane.only));assert.equal(matches.length,1);
	const [a]=matches;assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[lane.run,lane.verifier,branch,run.repository.id,run.repository.id]);
	assert.equal(a.expired,false);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=lane.maxMiB*2**20);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at));return a;
}
/**
 * Match the terminal artifact to the specific bytes already authenticated, downloaded and replayed.
 *
 * @param initial - Original early metadata.
 * @param terminal - Original from the unchanged terminal reader.
 */
export function sameRetainedUpload(initial,terminal){assert.deepEqual(identity(terminal),identity(initial));}
/**
 * While siblings run, keep only replay results in memory. The normal terminal reader remains
 * mandatory, including its complete artifact list and raw upload events. No early receipt exists.
 *
 * @param lane - Immutable selected suite.
 * @param siblings - All possible uploads from its workflow.
 * @param early - Opt in to starting once the selected upload is complete.
 */
export function openRetainedNpmSuite(lane,siblings,early)
{
	const terminal=()=>npmExchangeOriginal(lane,siblings),api=p=>JSON.parse(corpusApi(p));
	const run=early?api("runs/"+lane.run):null;
	if(!early||run.status==="completed")
	{
		const verified=terminal();return {a: verified.a,finish: async()=>verified};
	}
	const initial=retainedSuiteUpload(lane,run,api("jobs/"+lane.job),api("runs/"+lane.run+"/artifacts?per_page=100"));
	const a=api("artifacts/"+initial.id);sameRetainedUpload(initial,a);
	const finish=async()=>{
		console.log(lane.only+": independent replay finished; waiting for terminal evidence (no receipt written).");
		const deadline=Date.now()+6*3600000;
		while(true)
		{
			const latest=api("runs/"+lane.run);assert.deepEqual([latest.id,latest.run_attempt,latest.head_sha],[lane.run,1,lane.verifier]);
			if(latest.status==="completed")break;
			assert.equal(latest.status,"in_progress");assert.ok(Date.now()<deadline,"Timed out without terminal evidence");await sleep(120000);
		}
		const verified=terminal();sameRetainedUpload(a,verified.a);return verified;
	};
	return {a,finish};
}

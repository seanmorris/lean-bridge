/** @file Authenticate both trials and the exact original uploads of a single-job candidate build. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";

const good=n=>Number.isSafeInteger(n) && n>0;
/**
 * Authenticate the ordered clean-build logs for one group or a serial list of ABIs.
 *
 * @param events - Timestamp-stripped original runner lines.
 * @param groups - Ordered group names fixed by the verifier; never taken from the upload.
 * @param start - Literal message emitted at the beginning of each build.
 * @param finish - Prefix of the final comparison hash.
 */
export function checkTrialBuildOrder(events,groups,start,finish)
{
	assert.ok(groups.length>0);assert.equal(new Set(groups).size,groups.length);
	const digest=prefix=>{
		const found=events.filter(s=>s.startsWith(prefix));assert.equal(found.length,1,prefix);
		const h=found[0].slice(prefix.length);assert.match(h,/^[a-f0-9]{64}$/u);return h;
	};
	const series={},order=[];
	for(const group of groups)
	{
		const pair=["first","second"].map(p=>digest(group+"/"+p+" verified "));assert.equal(pair[0],pair[1]);
		series[group]=pair;
		order.push(...["first","second"].flatMap((p,i)=>[group+"/"+p+": "+start,group+"/"+p+" verified "+pair[i]]));
	}
	const comparison=digest(finish);order.push(finish+comparison);
	assert.deepEqual(events.filter(e=>order.includes(e)),order);
	return {series,comparison};
}
/**
 * Each suite restarts its pass names; bind its results to its own non-overlapping log window.
 *
 * @param events - Original runner lines with timestamps removed.
 * @param groups - Expected clean builds in each suite.
 * @param batches - Verifier-defined start and end markers by suite.
 */
export function checkTrialBatches(events,groups,batches)
{
	const series={},comparison={};let previous=-1;
	assert.ok(Object.keys(batches).length>0);
	for(const [id,{start,finish}] of Object.entries(batches))
	{
		const first=groups[0]+"/first: "+start,starts=[],ends=[];
		events.forEach((e,i)=>{if(e===first)starts.push(i);if(e.startsWith(finish))ends.push(i);});
		assert.equal(starts.length,1,first);assert.equal(ends.length,1,finish);
		assert.ok(previous<starts[0]&&starts[0]<ends[0],"Missing or overlapping build window for "+id);
		const g=checkTrialBuildOrder(events.slice(starts[0],ends[0]+1),groups,start,finish);
		series[id]=g.series;comparison[id]=g.comparison;previous=ends[0];
	}
	return {series,comparison};
}
/**
 * Match a suite's exact tag, workflow, runner steps, ordered build results, and original upload events.
 *
 * @param spec - Verifier-controlled description for this suite, not metadata supplied by the runner.
 * @param ids - Expected run and job IDs.
 * @param run - Terminal Actions run.
 * @param job - Its sole first-attempt job.
 * @param artifacts - Individually fetched upload metadata.
 * @param log - Original runner log bytes.
 */
export function checkCandidateTrialOrigin(spec,ids,run,job,artifacts,log)
{
	const {verifier,workflow,tag,title,steps,uploads,group,start,finish}=spec;
	const repo="seanmorris/lean-bridge";
	assert.ok([ids.run,ids.job].every(good));assert.match(verifier,/^[a-f0-9]{40}$/u);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path,run.event,run.head_branch],[repo,repo,".github/workflows/"+workflow,"create",tag+verifier]);
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha,job.run_id],[ids.run,ids.job,verifier,verifier,ids.run]);
	assert.deepEqual([run.run_attempt,job.run_attempt,run.status,job.status,run.conclusion,job.conclusion],[1,1,"completed","completed","success","success"]);
	assert.equal(job.name,title);assert.ok(job.labels.includes("ubuntu-24.04"));
	for(const name of steps) assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>s.conclusion),["success"],name);
	const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	const {series,comparison,captures}=spec.checkOrder?spec.checkOrder(events):spec.batches?checkTrialBatches(events,spec.groups,spec.batches):checkTrialBuildOrder(events,spec.groups??[group],start,finish);
	const builds=spec.groups?series:series[group];
	assert.equal(artifacts.length,Object.keys(uploads).length);assert.equal(new Set(artifacts.map(a=>a.id)).size,artifacts.length);
	const original={};
	for(const [key,[prefix,mib]] of Object.entries(uploads))
	{
		const found=artifacts.filter(a=>a.name===prefix+verifier);assert.equal(found.length,1,key);const [a]=found;
		assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[ids.run,verifier,false]);
		assert.ok(good(a.id) && good(a.size_in_bytes) && a.size_in_bytes<=mib*2**20);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
		checkUploadEvent(events,a);original[key]=a;
	}
	return {builds,comparison,...captures?{captures}:{},uploads: original,log: sha256(log),hosted: {...ids,attempt: 1}};
}
/**
 * Read immutable attempt details, not cached status from a neighboring job.
 *
 * @param spec - Expected suite and upload limits.
 * @param ids - Expected run and job IDs.
 */
export function fetchCandidateTrialOrigin(spec,ids)
{
	assert.ok([ids.run,ids.job].every(good));
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+ids.run),job=singleAttemptJob(api,run);
	assert.equal(job.id,ids.job);
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	const list=api("runs/"+ids.run+"/artifacts?per_page=100"),n=Object.keys(spec.uploads).length;
	assert.deepEqual([list.total_count,list.artifacts.length],[n,n]);
	const uploads=list.artifacts.map(a=>{assert.ok(good(a.id));const x=api("artifacts/"+a.id);assert.equal(x.id,a.id);return x;});
	return checkCandidateTrialOrigin(spec,ids,run,job,uploads,corpusApi("jobs/"+ids.job+"/logs"));
}

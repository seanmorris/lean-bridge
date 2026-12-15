/** @file Authenticate one completed matrix job without requiring its siblings to finish first. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";

/**
 * Bind the first attempt's successful steps and terminal upload to the pinned create event.
 *
 * @param options - Expected run, verifier, immutable tag, job title, steps and archive name.
 */
export function stockNpmAuditUpload(options)
{
	const {runId,verifier,tag,title,steps,name}=options;
	const repo="seanmorris/lean-bridge",branch="ci/vo1224-stock-npm-"+tag+"/"+verifier;
	const api=path=>JSON.parse(corpusApi(path)),run=api("runs/"+runId);
	const only=xs=>{assert.equal(xs.length,1);return xs[0];};
	assert.deepEqual([run.id,run.head_sha,run.head_branch,run.event,run.run_attempt],[runId,verifier,branch,"create",1]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path],[repo,repo,".github/workflows/candidate-repaired-npm-clients.yml"]);
	const jobs=api("runs/"+runId+"/attempts/1/jobs?per_page=100");
	assert.equal(jobs.jobs.length,jobs.total_count);
	const job=only(jobs.jobs.filter(j=>j.name===title));
	assert.deepEqual([job.run_id,job.run_attempt,job.head_sha,job.status,job.conclusion,job.runner_group_name],[runId,1,verifier,"completed","success","GitHub Actions"]);
	for(const step of steps)assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
	const list=api("runs/"+runId+"/artifacts?per_page=100");
	assert.equal(list.artifacts.length,list.total_count);
	const a=only(list.artifacts.filter(x=>x.name===name)),source=a.workflow_run;
	assert.deepEqual([source.id,source.head_sha,source.head_branch,source.repository_id,source.head_repository_id,a.expired],[runId,verifier,branch,run.repository.id,run.repository.id,false]);
	const log=corpusApi("jobs/"+job.id+"/logs");
	const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);
	const hosted={verifier,run: runId,job: job.id,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
	return {hosted,events,a};
}

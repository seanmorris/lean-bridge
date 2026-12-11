/** @file Bind one complete original Actions upload to its pinned run, job, repository, steps and digest. */
import assert from "node:assert/strict";
import {singleAttemptJob,checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";

/**
 * Reject other attempts, branches, products or unauthenticated ZIPs before downloading anything.
 *
 * @param lane - Trusted original run, job, workflow and upload selection.
 */
export function singleSuccessorUpload(lane)
{
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
	const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
	const [a]=list.artifacts;checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
	assert.equal(job.runner_group_name,"GitHub Actions");
	assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
	const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);return {a,log,events,run,job};
}

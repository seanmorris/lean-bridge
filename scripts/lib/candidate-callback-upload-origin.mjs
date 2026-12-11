/** @file Authenticate every expected original upload before opening any artifact. */
import assert from "node:assert/strict";
import {singleAttemptJob,checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin,installedArtifactName} from "./candidate-installed-origin.mjs";

/**
 * Authenticate the callback run's control and each per-route upload.
 *
 * @param lane - Pinned candidate and workflow.
 * @param stepName - Resolve an upload key to its workflow step.
 * @param options - Include a second ordinary author when present.
 * @param options.peer - Whether each pass also built a peer package.
 */
export function callbackUploads(lane,stepName,{peer=false}={})
{
	const keys=["control",...["first","second"].flatMap(pass=>(peer?["ordinary","peer","reviewed"]:["ordinary","reviewed"]).map(route=>pass+"-"+route))];
	return namedCandidateUploads(lane,keys,stepName);
}

/**
 * Verify terminal job, original upload identities and corresponding digest events.
 *
 * @param lane - Pinned candidate and workflow.
 * @param keys - Exact expected upload selection.
 * @param stepName - Resolve an upload key to its workflow step.
 * @param options - Per-archive expansion limits.
 * @param options.maxArchiveMiB - Maximum compressed size allowed for a package upload.
 */
export function namedCandidateUploads(lane,keys,stepName,{maxArchiveMiB=220}={})
{
	assert.ok(Number.isSafeInteger(maxArchiveMiB) && maxArchiveMiB>0 && maxArchiveMiB<=512);
	assert.ok(keys.length>1 && keys[0]==="control" && new Set(keys).size===keys.length && keys.every(k=>/^[0-9a-z-]+$/u.test(k)));
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run);
	assert.equal(run.head_sha,lane.verifier);assert.equal(run.path,".github/workflows/"+lane.workflow);
	const job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);assert.equal(job.runner_group_name,"GitHub Actions");
	const list=api("runs/"+lane.run+"/artifacts?per_page=100");
	assert.deepEqual([list.total_count,list.artifacts.length],[keys.length,keys.length]);
	const log=corpusApi("jobs/"+job.id+"/logs");
	const events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2)),uploads={},pins={};
	for(const key of keys)
	{
		const only=(lane.artifactStem??lane.tag)+"-"+key,name=installedArtifactName({...lane,artifactPrefix: ""},only),hits=list.artifacts.filter(a=>a.name===name);
		assert.equal(hits.length,1,key);const a=api("artifacts/"+hits[0].id);assert.equal(a.id,hits[0].id);
		checkInstalledSuiteOrigin({...lane,only,artifactPrefix: "",requireSuccess: true,uploadStep: stepName(key),maxMiB: key==="control"?16:maxArchiveMiB},only,run,job,a);
		checkUploadEvent(events,a);uploads[key]=a;pins[key]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	}
	return {uploads,pins,events,log,run,job};
}

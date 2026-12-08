/** @file Authenticate exactly two first-attempt HostNull uploads and their paired build logs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
export const managedVerifier="3191ff7f5997ff20d1165a9edea14904975afa79";
export const managedRuns={jvm: {run: 48142963232,job: 147749283086},dotnet: {run: 48144256863,job: 147753818820}};
export const managedProfiles={jvm: ["java","kotlin"],dotnet: ["dotnet"]};
export const managedRoutes=["ordinary","reviewed"],managedPositions=["parameter","result","field","callback-parameter","callback-result"];
/**
 * Refuse a sibling workflow, later attempt, partial job or substituted route archive.
 *
 * @param group - The exact selected ecosystem.
 */
export function managedNullOrigin(group)
{
	assert.ok(Object.hasOwn(managedRuns,group));const ids=managedRuns[group],api=p=>JSON.parse(corpusApi(p));
	const run=api("runs/"+ids.run),job=singleAttemptJob(api,run),list=api("runs/"+ids.run+"/artifacts?per_page=100");
	assert.deepEqual([list.total_count,list.artifacts.length],[2,2]);
	const log=corpusApi("jobs/"+ids.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	const builds=events.filter(s=>s===group+" first: execute original source and reviewed package installs" || s===group+" second: execute original source and reviewed package installs");
	assert.deepEqual(builds,["first","second"].map(pass=>group+" "+pass+": execute original source and reviewed package installs"));
	const originals={};
	for(const route of managedRoutes)
	{
		const tag=group+"-host-null",suite=tag+"-"+route;
		const lane={...ids,verifier: managedVerifier,workflow: "candidate-managed-host-null.yml",title: "Installed HostNull in "+(group==="jvm"?"Java and Kotlin":".NET"),setup: ["Check out the verifier","Check out the immutable candidate","Install the candidate tools and check original inputs"],execution: "Build both author routes twice and execute the relocated consumers",uploadStep: "Retain the original "+route+" packages and repeat observations",tag,only: suite,host: group,requireSuccess: true};
		const selected=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+managedVerifier);assert.equal(selected.length,1);
		const a=api("artifacts/"+selected[0].id);assert.equal(a.id,selected[0].id);checkInstalledSuiteOrigin({...lane,maxMiB: 96},suite,run,job,a);checkUploadEvent(events,a);
		const prefix=route+" verified "+group+" HostNull ",hashes=events.filter(s=>s.startsWith(prefix)).map(s=>s.slice(prefix.length));
		assert.equal(hashes.length,1);assert.match(hashes[0],/^[a-f0-9]{64}$/u);
		originals[route]={artifact: a,comparison: hashes[0]};
	}
	return {hosted: {...ids,attempt: 1,conclusion: job.conclusion},log: sha256(log),originals};
}

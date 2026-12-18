/** @file Authenticate exactly two first-attempt HostNull uploads and their paired build logs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {corpusCandidate,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedNullVerifier="3879bb528c5489c416b9c16778a9ff5497938d8c";
export const managedVerifier="3191ff7f5997ff20d1165a9edea14904975afa79";
export const stockNullNuget={verifier: "34d1da930fdbaad25c3087c8b641885681b807cc",run: 48949811832,job: 150554092581};
export const stockNullMavenVerifier="4a04b9978558ef5fea615a32f0362f4c3e83d00e";
export const managedRuns={jvm: {run: 48142963232,job: 147749283086},dotnet: {run: 48144256863,job: 147753818820}};
export const managedProfiles={jvm: ["java","kotlin"],dotnet: ["dotnet"]};
export const managedRoutes=["ordinary","reviewed"],managedPositions=["parameter","result","field","callback-parameter","callback-result"];
/**
 * Refuse a sibling workflow, later attempt, partial job or substituted route archive.
 *
 * @param group - The exact selected ecosystem.
 * @param successor - Require the fixed-product package-manager workflow.
 * @param [selection] - Original run and job, required only for the new Maven lane.
 * @param repair - Use the repaired producer and verification records instead of the original control.
 */
export function managedNullOrigin(group,successor=false,selection,repair=false)
{
	assert.ok(Object.hasOwn(managedRuns,group));const maven=successor&&group==="jvm";
	if(repair)assert.ok(successor);if(maven||repair)assert.ok([selection?.run,selection?.job].every(n=>Number.isSafeInteger(n)&&n>0));else assert.equal(selection,undefined);
	const {run: runId,job: jobId}=maven||repair?selection:successor?stockNullNuget:managedRuns[group],ids={run: runId,job: jobId},api=p=>JSON.parse(corpusApi(p));
	const candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate,verifier=repair?repairedNullVerifier:maven?stockNullMavenVerifier:successor?stockNullNuget.verifier:managedVerifier;
	const run=api("runs/"+ids.run),job=singleAttemptJob(api,run),list=api("runs/"+ids.run+"/artifacts?per_page=100");
	assert.deepEqual([list.total_count,list.artifacts.length],[2,2]);
	const log=corpusApi("jobs/"+ids.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	const builds=events.filter(s=>s===group+" first: execute original source and reviewed package installs" || s===group+" second: execute original source and reviewed package installs");
	assert.deepEqual(builds,["first","second"].map(pass=>group+" "+pass+": execute original source and reviewed package installs"));
	const originals={};
	for(const route of managedRoutes)
	{
		const tag=(repair?"repaired-":successor?"unified-":"")+group+"-host-null",suite=group+"-host-null-"+route;
		const title=successor?"Installed "+(repair?"repaired":"successor")+" HostNull by "+(maven?"Maven coordinate":"NuGet package name"):"Installed HostNull in "+(group==="jvm"?"Java and Kotlin":".NET");
		const setup=["Check out the verifier","Check out the immutable candidate","Install the candidate tools and check original inputs"];
		if(maven)setup.push("Prepare the locked third-party-only Maven repository");
		const lane={...ids,verifier,artifactProduct: candidate,workflow: "candidate-managed-host-null.yml",title,setup,execution: "Build both author routes twice and execute the relocated consumers",uploadStep: "Retain the original "+route+" packages and repeat observations",tag,only: suite,host: group,requireSuccess: true};
		const selected=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+verifier);assert.equal(selected.length,1);
		const a=api("artifacts/"+selected[0].id);assert.equal(a.id,selected[0].id);checkInstalledSuiteOrigin({...lane,maxMiB: 96},suite,run,job,a);checkUploadEvent(events,a);
		const prefix=route+" verified "+group+" HostNull ",hashes=events.filter(s=>s.startsWith(prefix)).map(s=>s.slice(prefix.length));
		assert.equal(hashes.length,1);assert.match(hashes[0],/^[a-f0-9]{64}$/u);
		originals[route]={artifact: a,comparison: hashes[0]};
		if(repair)originals[route].captures=Object.fromEntries(["first","second"].map(pass=>{
			const lead=route+" "+pass+" observed HostNull compiler call ",lines=events.filter(s=>s.startsWith(lead));assert.equal(lines.length,1);
			const h=lines[0].slice(lead.length);assert.match(h,/^[0-9a-f]{64}$/u);return [pass,h];
		}));
		if(successor)
		{
			for(const k of ["name","size_in_bytes","digest","workflow_run"])assert.deepEqual(a[k],selected[0][k]);
			assert.deepEqual([job.runner_group_name,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],["GitHub Actions",run.head_branch,run.repository.id,run.head_repository.id]);
			originals[route].named=Object.fromEntries(["first","second"].map(pass=>{
				const line=route+" "+pass+(maven?" Maven":" NuGet")+" component-only deployment ",matches=events.filter(e=>e.startsWith(line));assert.equal(matches.length,1);
				const hash=matches[0].slice(line.length);assert.match(hash,/^[a-f0-9]{64}$/u);return [pass,hash];
			}));
		}
	}
	return {verifier,hosted: {...ids,attempt: 1,conclusion: job.conclusion},log: sha256(log),originals};
}

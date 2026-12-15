/** @file Identify one accepted suite in the pinned managed cold build, without depending on sibling success. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {singleAttemptJob,checkUploadEvent} from "./candidate-actions-upload.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const managedSignatureVerifier="b2b9f0989052ef9f56d77a9905d3098a459f2253",managedSignatureRun=49064291435;
/**
 * Select the hosted managed signature producer for this package family.
 *
 * @param group - Package group under review.
 */
export function managedSignatureSource(group)
{
	assert.ok(["jvm","dotnet"].includes(group));
	return group==="jvm"?{verifier: managedSignatureVerifier,run: managedSignatureRun,job: 150922890426}
		:{verifier: "c9b7c7983f5bcdb23ddedac992a3836237b78bf0",run: 49067801521,job: 150934119373};
}
/**
 * Resolve the managed signature upload and its authenticated origin.
 *
 * @param suite - Selected application or signature suite.
 * @param api - Read the hosted job and upload metadata.
 * @param group - Package group under review.
 */
export function managedSignatureOrigin(suite,api=corpusApi,group="jvm")
{
	assert.ok(["direct-fin","dependent","defaults"].includes(suite));
	const {verifier,run,job: jobId}=managedSignatureSource(group);
	const ref="ci/vo1224-managed-signatures/"+verifier,repo="seanmorris/lean-bridge",get=p=>JSON.parse(api(p));
	const r=get("runs/"+run);
	assert.deepEqual([r.id,r.head_sha,r.head_branch,r.path,r.repository.full_name,r.head_repository.full_name,r.event,r.run_attempt],
		[run,verifier,ref,".github/workflows/installed-managed-signatures.yml",repo,repo,"create",1]);
	const job=singleAttemptJob(get,r);
	assert.deepEqual([job.id,job.head_sha,job.name,job.runner_group_name],[jobId,verifier,"Repaired NuGet and Maven bounds and defaults","GitHub Actions"]);
	assert.ok(job.labels.includes("ubuntu-24.04")&&["success","failure"].includes(job.conclusion));
	const one=xs=>{assert.equal(xs.length,1);return xs[0];};
	let n=0;for(const name of ["Check out verifier","Check out immutable product",...group==="dotnet"?["Isolate the original fixed-bound publisher SDKs"]:[],"Match pinned authors and install managed toolchains","Check both installed "+suite+" routes","Retain both "+suite+" SDKs and build receipts"])
	{
		const step=one(job.steps.filter(v=>v.name===name));assert.ok(step.number>n);n=step.number;assert.equal(step.conclusion,"success",name);
	}
	const page=get("runs/"+r.id+"/artifacts?per_page=100"),name="repaired-managed-"+suite+"-"+workshopPackageProduct+"-"+verifier;
	assert.equal(page.total_count,page.artifacts.length);assert.ok(page.total_count>0&&page.total_count<=3);
	const id=one(page.artifacts.filter(v=>v.name===name)).id,a=get("artifacts/"+id);
	assert.deepEqual([a.id,a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
		[id,name,false,r.id,verifier,ref,r.repository.id,r.repository.id]);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
	const raw=api("jobs/"+job.id+"/logs"),lines=raw.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(lines,a);const prefix="Repaired managed "+suite+" cold builds and installed clients ",line=one(lines.filter(s=>s.startsWith(prefix))),comparison=line.slice(prefix.length);
	assert.match(comparison,/^[a-f0-9]{64}$/u);
	return {artifact: a,comparison,hosted: {run: r.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(raw)}};
}

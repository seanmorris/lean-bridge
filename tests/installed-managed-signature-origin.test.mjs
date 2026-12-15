/** @file Validate the managed signature producer behind each installed application. */
import assert from "node:assert/strict";
import test from "node:test";
import {managedSignatureOrigin,managedSignatureSource} from "../scripts/lib/installed-managed-signature-origin.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
for(const group of ["jvm","dotnet"])test(group+" staging needs its own pinned publisher, completed suite, attempt, comparison and upload",()=>{
	const {run,job,verifier}=managedSignatureSource(group),suite="dependent",ref="ci/vo1224-managed-signatures/"+verifier,repo={full_name: "seanmorris/lean-bridge",id: 5};
	const r={id: run,head_sha: verifier,head_branch: ref,path: ".github/workflows/installed-managed-signatures.yml",repository: repo,head_repository: repo,event: "create",run_attempt: 1,status: "completed"};
	const names=["Check out verifier","Check out immutable product",...group==="dotnet"?["Isolate the original fixed-bound publisher SDKs"]:[],"Match pinned authors and install managed toolchains","Check both installed dependent routes","Retain both dependent SDKs and build receipts"];
	const j={
		id: job
		, run_id: run
		, head_sha: verifier
		, run_attempt: 1
		, status: "completed"
		, conclusion: "failure"
		, name: "Repaired NuGet and Maven bounds and defaults"
		, runner_group_name: "GitHub Actions"
		, labels: ["ubuntu-24.04"]
		, started_at: "2026-12-13T02:00:00Z"
		, completed_at: "2026-12-13T02:07:00Z"
		, steps: names.map((name,i)=>({name,number: i+1,conclusion: "success"}))};
	const name="repaired-managed-dependent-"+product+"-"+verifier,signature="a".repeat(64),sum="c".repeat(64),a={
		id: 27,name,digest: "sha256:"+sum,size_in_bytes: 102,expired: false
		, created_at: "2026-12-13T02:05:00Z"
		, workflow_run: {id: run,head_sha: verifier,head_branch: ref,repository_id: 5,head_repository_id: 5}};
	const log=[
		"Repaired managed dependent cold builds and installed clients "+signature
		, "SHA256 digest of uploaded artifact is "+sum
		, "Artifact "+name+" has been successfully uploaded! Final size is 102 bytes. Artifact ID is 27"].map(s=>"2026-12-13T02:05:00Z "+s).join("\n");
	const check=(meta,task,archive,events)=>managedSignatureOrigin(suite,p=>{
		if(p==="jobs/"+job+"/logs")return Buffer.from(events);
		const map={["runs/"+run]: meta,["runs/"+run+"/attempts/1/jobs?per_page=1"]: {total_count: 1,jobs: [task]},["runs/"+run+"/artifacts?per_page=100"]: {total_count: 1,artifacts: [a]},"artifacts/27": archive};
		assert.ok(Object.hasOwn(map,p));return Buffer.from(JSON.stringify(map[p]));
	},group);
	assert.equal(check(r,j,a,log).comparison,signature);
	for(const swap of [x=>x.run_attempt++,x=>x.event="push",x=>x.head_branch="main"])
{const x=structuredClone(r);swap(x);assert.throws(()=>check(x,j,a,log));}
	for(const swap of [x=>x.steps[3].conclusion="failure",x=>x.steps[4].conclusion="skipped",x=>x.id++])
{const x=structuredClone(j);swap(x);assert.throws(()=>check(r,x,a,log));}
	for(const swap of [x=>x.expired=true,x=>x.workflow_run.head_repository_id++,x=>x.size_in_bytes++])
{const x=structuredClone(a);swap(x);assert.throws(()=>check(r,j,x,log));}
	for(const l of [log.replace(signature,"missing"),log.replace("managed dependent","managed defaults"),log.replace(sum,"f".repeat(64)),log+"\n"+log])assert.throws(()=>check(r,j,a,l));
});

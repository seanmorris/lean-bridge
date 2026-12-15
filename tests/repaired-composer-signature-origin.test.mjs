/** @file Trace Composer signature evidence to its original producer. */
import assert from "node:assert/strict";
import test from "node:test";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {repairedComposerSignatureOrigin,repairedComposerSignatureVerifier as verifier} from "../scripts/lib/repaired-composer-signature-origin.mjs";
test("completed PHP suite evidence needs both uploads and both ordered cold passes even when a sibling failed",()=>{
	const suite="defaults",run=240,job=481,repo={id: 9,full_name: "seanmorris/lean-bridge"},ref="ci/vo1224-repaired-composer-signatures/"+verifier;
	const routes=["ordinary-source","reviewed-ir"],sig="a".repeat(64),date="2026-12-13T05:00:00Z";
	const r={id: run,run_attempt: 1,status: "completed",conclusion: "failure",head_sha: verifier,head_branch: ref,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/candidate-composer-signatures.yml"};
	const names=["Check out the verifier","Check out the immutable candidate","Install pinned Lean and PHP 8.3 CLI tools","Install and run defaults Composer callers",...routes.map(n=>"Retain defaults "+n+" Composer evidence")];
	const task={
		run_id: run
		, id: job
		, run_attempt: 1
		, status: "completed"
		, conclusion: "failure"
		, head_sha: verifier
		, name: "Installed PHP defaults, dependent bounds and specializations"
		, labels: ["ubuntu-24.04"]
		, runner_group_name: "GitHub Actions"
		, started_at: "2026-12-13T04:00:00Z"
		, completed_at: "2026-12-13T06:00:00Z"
		, steps: names.map((name,i)=>({name,conclusion: "success",number: i+1}))};
	const aa=routes.map((name,i)=>({
		id: 27+i
		, name: "composer-signatures-defaults-"+name+"-"+workshopPackageProduct+"-"+verifier
		, expired: false
		, created_at: date
		, digest: "sha256:"+String(i+1).repeat(64)
		, size_in_bytes: 456
		, workflow_run: {id: run,head_sha: verifier,head_branch: ref,repository_id: 9,head_repository_id: 9}}));
	const events=[...routes.flatMap(n=>["first","second"].flatMap(p=>[n+"/"+p+": clean native PHP defaults build and installed signature callers",n+"/"+p+" verified "+sig]))
		, "Verified native PHP defaults signature routes: "+sig
		, "Repaired Composer defaults cold builds and installed clients "+sig
		, ...aa.flatMap(a=>["SHA256 digest of uploaded artifact is "+a.digest.slice(7),"Artifact "+a.name+" has been successfully uploaded! Final size is 456 bytes. Artifact ID is "+a.id])];
	const check=(runMeta,taskMeta,uploads,lines)=>repairedComposerSignatureOrigin(suite,run,job,p=>{
		if(p==="jobs/481/logs")return Buffer.from(lines.map(l=>date+" "+l).join("\n"));
		const data={
			"runs/240": runMeta
			, "runs/240/attempts/1/jobs?per_page=1": {total_count: 1,jobs: [taskMeta]}
			, "runs/240/artifacts?per_page=100": {total_count: aa.length,artifacts: aa}
			, "artifacts/27": uploads[0]
			, "artifacts/28": uploads[1]};assert.ok(Object.hasOwn(data,p));return Buffer.from(JSON.stringify(data[p]));
	});
	assert.equal(check(r,task,aa,events).check,sig);
	assert.throws(()=>check({...r,head_branch: "master"},task,aa,events));
	assert.throws(()=>check(r,{...task,steps: task.steps.filter(s=>s.name!==names.at(-1))},aa,events));
	assert.throws(()=>check(r,task,[aa[0],{...aa[1],expired: true}],events));
	assert.throws(()=>check(r,task,aa,events.filter(e=>!e.includes("reviewed-ir/second"))));
	assert.throws(()=>check(r,task,aa,events.slice(0,-1)));
});

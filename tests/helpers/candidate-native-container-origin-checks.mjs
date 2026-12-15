/** @file A sibling upload or command echo cannot prove either installed C-family run. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkContainerComparison,checkContainerOrigin,containerOrigin,containerUpload,phpContainerOrigin} from "../../scripts/lib/candidate-native-container-origin.mjs";
const suite="native-aliases",digest="e".repeat(64),v=containerOrigin.verifier,repo={full_name: "seanmorris/lean-bridge"};
test("the actual alias suite must start twice and report its own original comparison",()=>{
	const lines=[suite+" first started",suite+" second started",suite+" checked: "+digest];
	checkContainerComparison(lines,suite,digest);
	for(const bad of [lines.slice(1),[lines[1],lines[0],lines[2]],[...lines,lines[2]],lines.map(s=>s.replace(suite,"native-lists"))])assert.throws(()=>checkContainerComparison(bad,suite,digest));
});
test("an upload receipt is tied to its exact tag, attempt, completed steps and artifact digest",()=>{
	const run={id: containerOrigin.run,head_sha: v,repository: repo,head_repository: repo,path: ".github/workflows/candidate-native-container-fields.yml",event: "create",head_branch: "ci/vo1224-native-container-fields/"+v,status: "completed",run_attempt: 1,conclusion: "success"};
	const job={run_id: run.id,id: containerOrigin.job,head_sha: v,run_attempt: 1,status: "completed",conclusion: "success",labels: ["ubuntu-24.04"],runner_group_name: "GitHub Actions",runner_name: "runner",name: "Installed C and C++ alias and List record members",started_at: "2026-01-01T00:00:00Z",completed_at: "2026-01-01T00:03:00Z",steps: ["Check out the verifier","Check out the immutable candidate","Install the pinned Lean toolchain and native compilers","Check the field contracts before compiling the candidate","Build and exercise both alias and List releases twice","Retain both aliases builds and original installed clients"].map(name=>({name,conclusion: "success"}))};
	const a={id: 2,size_in_bytes: 17,workflow_run: {id: run.id,head_sha: v},expired: false,name: containerUpload(suite),digest: "sha256:"+digest,created_at: "2026-01-01T00:02:00Z"};
	const events=["SHA256 digest of uploaded artifact is "+digest,"Artifact "+a.name+" has been successfully uploaded! Final size is 17 bytes. Artifact ID is 2"];
	checkContainerOrigin(suite,run,job,a,events);
	assert.throws(()=>checkContainerOrigin("php-aliases",run,job,a,events));
	for(const change of [(r)=>{r.head_branch="main";},(r,j)=>{j.steps[3].conclusion="failure";},(r,j,u)=>{u.name=containerUpload("native-lists");},(r,j,u)=>{u.digest="sha256:"+"0".repeat(64);},(r,j,u)=>{u.workflow_run.id++;}])
{
		const inputs=structuredClone([run,job,a]);change(...inputs);assert.throws(()=>checkContainerOrigin(suite,...inputs,events));
}
});
test("Composer build markers and upload names cannot be substituted with a native sibling",()=>{
	const s="php-variants",lines=[s+" first started",s+" second started",s+" checked: "+digest];
	checkContainerComparison(lines,s,digest);
	assert.throws(()=>checkContainerComparison(lines,"php-aliases",digest));assert.throws(()=>checkContainerComparison(lines,"native-lists",digest));
	assert.ok(containerUpload(s).endsWith(phpContainerOrigin.verifier));assert.notEqual(containerUpload("php-aliases"),containerUpload("native-aliases"));
	assert.throws(()=>containerUpload("php-lists"));
});

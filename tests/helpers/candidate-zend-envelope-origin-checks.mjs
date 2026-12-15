/** @file Only the completed first-attempt field job and its own original upload qualify. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkEnvelopeUpload,envelopeLane as l} from "../../scripts/lib/candidate-zend-envelope-origin.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
const repo={full_name: "seanmorris/lean-bridge"},ok={status: "completed",conclusion: "success",run_attempt: 1};
const run={...ok,id: l.run,repository: repo,head_repository: repo,head_sha: l.verifier,path: ".github/workflows/"+l.workflow,event: "create",head_branch: "ci/vo1224-"+l.tag+"/"+l.verifier};
const optional=["Check out the exact Lean runtime sources for a cold build","Build the pinned shared wasm32 runtime when not restored"];
const job={...ok
	, id: l.job
	, run_id: l.run
	, name: l.title
	, head_sha: l.verifier
	, labels: ["ubuntu-24.04"]
	, runner_group_name: "GitHub Actions"
	, runner_name: "test runner"
	, started_at: "2026-12-10T03:50:00Z",completed_at: "2026-12-10T04:10:00Z"
	, steps: [...l.setup,...optional,l.execution,l.uploadStep].map(name=>({name,status: "completed",conclusion: optional.includes(name)?"skipped":"success"}))};
const a={
	id: 123
	, size_in_bytes: 4096
	, digest: "sha256:"+"5".repeat(64)
	, name: "zend-envelope-"+corpusCandidate+"-"+l.verifier
	, expired: false
	, workflow_run: {id: l.run,head_sha: l.verifier}
	, created_at: "2026-12-10T04:09:00Z"};
const events=["ordinary-source","ordinary-source","reviewed-ir","reviewed-ir"].map(r=>r+": 16 public PHP-Wasm field calls passed").concat([
	"4 relocated builds, 64 installed PHP calls; receipt, package bytes and observations agree within each route."
	, "SHA256 digest of uploaded artifact is "+a.digest.slice(7)
	, "Artifact "+a.name+" has been successfully uploaded! Final size is 4096 bytes. Artifact ID is 123"]);
test("authenticated field upload permits either proven runtime setup path; rejects reruns, missing calls and stale upload metadata",()=>{
	const inputs=[run,job,{total_count: 1,artifacts: [a]},a,events];
	checkEnvelopeUpload(...inputs);
	const cold=structuredClone(inputs);for(const s of cold[1].steps)if(optional.includes(s.name))s.conclusion="success";checkEnvelopeUpload(...cold);
	for(const change of [
		q=>{q[0].head_branch="master";}
		, q=>{q[1].run_attempt=2;}
		, q=>{q[1].conclusion="failure";}
		, q=>{q[1].steps=q[1].steps.filter(s=>s.name!==l.execution);}
		, q=>{q[1].steps.find(s=>s.name===optional[1]).conclusion="success";}
		, q=>{q[2].total_count=2;}
		, q=>{q[3]={...q[3],id: 456};}
		, q=>{q[3].expired=true;}
		, q=>{q[4].shift();}
		, q=>{q[4].splice(4,1);}
		, q=>{q[4][5]="SHA256 digest of uploaded artifact is "+"6".repeat(64);}
	]){
		const q=structuredClone(inputs);change(q);assert.throws(()=>checkEnvelopeUpload(...q));
	}
});

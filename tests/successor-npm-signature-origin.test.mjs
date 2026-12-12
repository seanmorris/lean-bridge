/** @file Check that only the selected suite's successful execution and upload can qualify. */
import assert from "node:assert/strict";
import test from "node:test";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {signatureLane,signatureArtifact} from "../scripts/lib/successor-npm-signature-origin.mjs";

const fixture=()=>{
	const lane=signatureLane("host-null",11,12),v=lane.verifier,repository={full_name: "seanmorris/lean-bridge"};
	const run={
		id: 11,head_sha: v,head_branch: "ci/vo1224-"+lane.tag+"/"+v
		, repository,head_repository: repository,event: "create"
		, path: ".github/workflows/"+lane.workflow,status: "completed"
		, run_attempt: 1,conclusion: "failure"
	};
	const steps=[...lane.setup,lane.execution,lane.uploadStep].map(name=>({name,conclusion: "success"}));
	steps.push({name: "Qualify specializations",conclusion: "failure"});
	const job={
		id: 12,run_id: 11,run_attempt: 1,head_sha: v,name: lane.title
		, labels: ["ubuntu-24.04"],status: "completed",conclusion: "failure"
		, started_at: "2026-01-01T00:00:00Z",completed_at: "2026-01-01T01:00:00Z"
		, steps
	};
	const a={
		id: 13,name: installedArtifactName(lane,lane.only),size_in_bytes: 1234
		, digest: "sha256:"+"a".repeat(64),created_at: "2026-01-01T00:45:00Z"
		, expired: false,workflow_run: {id: 11,head_sha: v}
	};
	return {lane,run,job,page: {total_count: 1,artifacts: [a]}};
};
const inspect=({lane,run,job,page})=>signatureArtifact(lane,run,job,page);
test("a red sibling cannot hide a successful checkout, qualification and upload",()=>{
	const f=fixture();assert.equal(inspect(f).id,13);
});
test("wrong origin, failed suite, skipped setup, expired and duplicate archives are not qualification",()=>{
	for(const change of [
		f=>{f.job.steps.find(s=>s.name===f.lane.execution).conclusion="failure";}
		, f=>{f.job.steps.find(s=>s.name===f.lane.uploadStep).conclusion="skipped";}
		, f=>{f.job.steps[0].conclusion="skipped";}
		, f=>{f.page.artifacts[0].name=installedArtifactName(f.lane,"specializations");}
		, f=>{f.page.artifacts[0].expired=true;}
		, f=>{f.page.artifacts.push({...f.page.artifacts[0],id: 14});f.page.total_count++;}
		, f=>{f.run.head_repository={full_name: "other/lean-bridge"};}
		, f=>{f.run.run_attempt=2;}
		, f=>{f.job.head_sha="9".repeat(40);}
	]) {
		const f=fixture();change(f);assert.throws(()=>inspect(f));
	}
});

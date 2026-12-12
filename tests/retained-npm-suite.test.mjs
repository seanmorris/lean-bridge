/** @file Starting a replay early cannot change the bytes or job that is admitted at the end. */
import assert from "node:assert/strict";
import test from "node:test";
import {retainedSuiteUpload,sameRetainedUpload} from "../scripts/lib/retained-npm-suite.mjs";
import {recordLane} from "../scripts/lib/successor-npm-record-origin.mjs";
import {npmExchangeLane} from "../scripts/lib/successor-npm-exchange-origin.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";

for(const lane of [recordLane("direct-proof",1,2),npmExchangeLane("ticket",1,2,true)])test(lane.only+": only its own completed upload can start replay early",()=>{
	const branch="ci/vo1224-"+lane.tag+"/"+lane.verifier,repo={full_name: "seanmorris/lean-bridge",id: 7};
	const run={id: 1,run_attempt: 1,event: "create",head_sha: lane.verifier,head_branch: branch,path: ".github/workflows/"+lane.workflow,repository: repo,head_repository: {...repo},status: "in_progress"};
	const steps=[...lane.setup,lane.execution,lane.uploadStep].map((name,i)=>({number: i+1,name,status: "completed",conclusion: "success"}));
	const job={id: 2,run_id: 1,run_attempt: 1,head_sha: lane.verifier,name: lane.title,runner_group_name: "GitHub Actions",labels: ["ubuntu-24.04"],status: "in_progress",started_at: "2026-12-12T01:00:00Z",steps};
	const a={id: 3,name: installedArtifactName(lane,lane.only),digest: "sha256:"+"b".repeat(64),size_in_bytes: 300,expired: false,created_at: "2026-12-12T02:00:00Z",workflow_run: {id: 1,head_sha: lane.verifier,head_branch: branch,repository_id: 7,head_repository_id: 7}};
	const data={run,job,page: {total_count: 1,artifacts: [a]}},pick=v=>retainedSuiteUpload(lane,v.run,v.job,v.page);assert.deepEqual(pick(data),a);
	for(const mutate of [
		v=>{v.job.steps.at(-1).status="in_progress";}
		, v=>{v.job.steps.at(-2).conclusion="failure";}
		, v=>{v.job.steps.reverse();v.job.steps[0].number=1;}
		, v=>{v.page.artifacts[0].name="a-sibling.zip";}
		, v=>{v.run.run_attempt=2;}
		, v=>{v.page.artifacts[0].workflow_run.head_sha="b".repeat(40);}
		, v=>{v.run.head_repository.full_name="other/repo";}
		, v=>{v.page.artifacts[0].expired=true;}
	]){
		const altered=structuredClone(data);mutate(altered);assert.throws(()=>pick(altered));
	}
	sameRetainedUpload(a,structuredClone(a));
	for(const [key,value] of [["id",4],["size_in_bytes",299],["expired",true],["digest","sha256:"+"c".repeat(64)],["workflow_run",{...a.workflow_run,id: 5}]])
		assert.throws(()=>sameRetainedUpload(a,{...a,[key]: value}));
});

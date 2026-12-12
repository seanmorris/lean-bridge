/** @file Even when their public npm names match, input-bearing and result-only packages are not interchangeable. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {nestedCheckedRecordReview} from "./helpers/nested-checked-record-fixture.mjs";
import {nestedNamedSelection,nestedNamedSites} from "../scripts/lib/successor-npm-nested-contract.mjs";
import {namedNestedInputs} from "../scripts/lib/successor-npm-nested-clients.mjs";
import {namedDirectProofInputs} from "../scripts/lib/successor-npm-direct-proof-clients.mjs";
import {recordLane,recordProducer,recordSuites} from "../scripts/lib/successor-npm-record-origin.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {npmExchangeArtifact} from "../scripts/lib/successor-npm-exchange-origin.mjs";

test("an output-only npm record archive cannot qualify an input or a Fin-field rejection",()=>{
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		const original=nestedCheckedRecordReview("full"),out=nestedCheckedRecordReview("result-only");
		assert.ok(nestedNamedSites("nested-full",path,original).includes("first.arg0"));
		assert.deepEqual(nestedNamedSites("nested-result-only",path,out),["produceOption.result?","produceArray.result[*]"]);
		assert.equal(nestedNamedSelection("nested-result-only",path).outcome.rejections,0);
		assert.throws(()=>nestedNamedSites("nested-full",path,out));assert.throws(()=>nestedNamedSites("nested-result-only",path,original));
		const packet=original.types.find(v=>v.name==="Packet");packet.source.extensions["lean-lang.org/nominal-refinements"].fields[0].bound="9";
		assert.throws(()=>nestedNamedSites("nested-full",path,original));
	}
});
test("original Lean, JS and the separately compiled strict callers are fixed independently for the two contracts",async()=>{
	const blob=p=>readFileSync(new URL("../"+p,import.meta.url));
	const nested=await namedNestedInputs(blob),direct=await namedDirectProofInputs(blob);
	assert.notEqual(nested.sources.caller,direct.sources.caller);assert.equal(new Set([nested.sources.full,nested.sources.fin,nested.sources.resultOnly,direct.sources.typed]).size,4);
	for(const inputs of [namedNestedInputs,namedDirectProofInputs])
		await assert.rejects(inputs(p=>p.endsWith(".lean")?Buffer.from("a different theorem"):blob(p)));
});
test("nested and direct-proof attestations require their own successful steps and source tag",()=>{
	const lanes=recordSuites.map(s=>recordLane(s,11,12)),[nested,direct]=lanes,repo={id: 7,full_name: "seanmorris/lean-bridge"},ref="ci/vo1224-"+direct.tag+"/"+recordProducer;
	const run={id: 11,run_attempt: 1,head_sha: recordProducer,event: "create",head_branch: ref,path: ".github/workflows/"+direct.workflow,repository: repo,head_repository: repo,status: "completed",conclusion: "failure"};
	const job={id: 12,run_id: 11,run_attempt: 1,head_sha: recordProducer,name: direct.title,runner_group_name: "GitHub Actions",labels: ["ubuntu-24.04"],started_at: "2026-12-12T10:00:00Z",completed_at: "2026-12-12T11:00:00Z",status: "completed",conclusion: "failure",steps: []};
	const step=(name,conclusion)=>job.steps.push({name,number: job.steps.length+1,status: "completed",conclusion});
	for(const name of direct.setup)step(name,"success");
	step(direct.execution,"success");step(direct.uploadStep,"success");step(nested.execution,"failure");step(nested.uploadStep,"skipped");
	const archive={id: 15,name: installedArtifactName(direct,direct.only),expired: false,size_in_bytes: 100,digest: "sha256:"+"b".repeat(64),created_at: "2026-12-12T10:30:00Z",workflow_run: {id: 11,head_sha: recordProducer,head_branch: ref,repository_id: 7,head_repository_id: 7}};
	const page={total_count: 1,artifacts: [archive]};assert.equal(npmExchangeArtifact(direct,run,job,page,lanes).id,archive.id);
	assert.throws(()=>npmExchangeArtifact(nested,run,job,page,lanes));
	assert.throws(()=>npmExchangeArtifact(direct,{...run,head_branch: "master"},job,page,lanes));
	assert.throws(()=>npmExchangeArtifact(direct,run,job,{...page,artifacts: [{...archive,name: installedArtifactName(nested,nested.only)}]},lanes));
});

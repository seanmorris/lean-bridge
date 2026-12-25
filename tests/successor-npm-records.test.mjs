/** @file Even when their public npm names match, input-bearing and result-only packages are not interchangeable. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {inventoryRecordPositions,recordReceiptPins} from "../scripts/lib/successor-npm-record-inventory.mjs";
import {nestedCheckedRecordReview} from "./helpers/nested-checked-record-fixture.mjs";
import {nestedNamedSelection,nestedNamedSites} from "../scripts/lib/successor-npm-nested-contract.mjs";
import {namedNestedInputs} from "../scripts/lib/successor-npm-nested-clients.mjs";
import {namedDirectProofInputs} from "../scripts/lib/successor-npm-direct-proof-clients.mjs";
import {recordLane,recordProducer,recordSuites} from "../scripts/lib/successor-npm-record-origin.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {npmExchangeArtifact} from "../scripts/lib/successor-npm-exchange-origin.mjs";

test("original npm receipts bind the terminal upload, relocated consumers, exact shared runtime and author variants",()=>{
	const artifact=(file,digest)=>{
		const path="docs/evidence/successor-c601940/"+file;let raw;
		try
		{raw=readFileSync(new URL("../"+path,import.meta.url));}
		catch(e)
		{if(e.code!=="ENOENT")throw e;raw=execFileSync("git",["show","HEAD:"+path],{maxBuffer: 4<<20});}
		assert.equal(sha256(raw),digest);return JSON.parse(raw);
	};
	const corpus=artifact("npm-corpus-hosted.json","8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc");
	for(const [suite,[digest]] of Object.entries(recordReceiptPins))
	{
		const r=artifact("npm-"+suite+"-hosted.json",digest),ids=inventoryRecordPositions(suite,r,corpus),nested=suite==="nested-records";
		assert.equal(new Set(ids).size,nested?50:20);
		for(const edit of [
			v=>{v.hosted.digest=v.log;}
			, v=>{v.checked.rows[0].clients.profiles["node-typescript"].relocated=false;}
			, v=>{v.checked.rows[1].facts.runtime=v.checked.rows[1].facts.component;}
			, v=>{v.checked.rows.reverse();}
			, v=>{if(nested)v.checked.rows[0].fin.contract.bound="11";else v.checked.rows[0].accepted.rejections=0;}
		]){const bad=structuredClone(r);edit(bad);assert.throws(()=>inventoryRecordPositions(suite,bad,corpus));}
	}
});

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
	const {artifactProduct}=recordLane("nested-records",11,12);
	const blob=p=>execFileSync("git",["show",artifactProduct+":"+p]);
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

/** @file Reject direct-signature provenance from the wrong workflow, scope or attempt. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,rm,cp,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkDependentOrigin,dependentVerifier} from "../../scripts/lib/candidate-dependent-origin.mjs";
import {npmContractArchive} from "../../scripts/lib/candidate-npm-contracts.mjs";
import {verifyComponentPackageReceipt} from "../../src/release/component-package-receipt.mjs";
import {readClosedPackageTarGz} from "./closed-package-tar.mjs";
import {directDependentContract} from "../../scripts/lib/candidate-dependent-contract.mjs";
import {checkDependentSourcePlan} from "../../scripts/lib/candidate-dependent-replay.mjs";
import {dependentSignatureRoutes,dependentSignatureFixture,dependentSignatureSelection} from "./dependent-signature-fixture.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

test("reconstruct the exact direct-signature source tree on both authoring routes",async t=>{
	for(const route of dependentSignatureRoutes)
	{
		const dir=await mkdtemp(join(tmpdir(),"lb-dependent-author-control-"));t.after(()=>rm(dir,{recursive: true}));
		await cp(dependentSignatureFixture,dir,{recursive: true});
		const selected=dependentSignatureSelection(route);
		await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(selected.configuration));
		if(selected.reviewed) await writeFile(join(dir,"api.binding-ir.json"),canonicalJson(selected.expected));
		const inputs={};for(const name of await readdir(dir)) inputs[name]=sha256(await readFile(join(dir,name)));
		const checked=await inspectLeanProject(dir),source={treeSha256: checked.sourceTreeSha256,inputs: checked.inputs};
		checkDependentSourcePlan(source,inputs,checked.sourceTreeSha256);
		assert.throws(()=>checkDependentSourcePlan(source,{...inputs,"DependentSignatures.lean": "0".repeat(64)},checked.sourceTreeSha256));
		assert.throws(()=>checkDependentSourcePlan({...source,inputs: source.inputs.slice(1)},inputs,checked.sourceTreeSha256));
	}
});

test("a genuine, verified dependent-record handoff does not prove a direct dependent signature",async t=>{
	const dir="docs/evidence/dependent-checked-record-browser-20261021/ordinary-source/records/handoff";
	const scratch=await mkdtemp(join(tmpdir(),"lb-direct-dependent-record-control-"));t.after(()=>rm(scratch,{recursive: true}));
	const archive=execFileSync("git",["archive",corpusCandidate+":"+dir],{maxBuffer: 16<<20});
	execFileSync("tar",["-x","-C",scratch],{input: archive});
	const receiptPath=join(scratch,"component-package-receipt.json"),verified=await verifyComponentPackageReceipt({receiptPath});
	assert.equal(verified.package,"dependentrecords@1.0.0");
	await assert.rejects(npmContractArchive(scratch,"direct-dependent",null,"ordinary-source"),{code: "ERR_ASSERTION"});
	const receipt=JSON.parse(await readFile(receiptPath)),app=readClosedPackageTarGz(await readFile(join(scratch,receipt.package.archive)),{root: "package"});
	const ir=JSON.parse(app.get("metadata/binding-ir.json"));assert.ok(ir.declarations.some(d=>d.name==="dependentTotal"));
	assert.throws(()=>directDependentContract(ir,app.get("index.mjs").toString(),app.get("index.d.ts").toString()));
});

test("only a successful two-argument producer and its own upload can qualify",()=>{
	const v=dependentVerifier,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: 2,repository: repo,head_repository: repo,path: ".github/workflows/candidate-npm-corpus.yml",event: "create",head_sha: v,head_branch: "ci/vo1224-npm-direct-dependent/"+v,status: "completed",conclusion: "success",run_attempt: 1};
	const steps=["Check out verifier without retained packages","Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once","Build and execute the direct dependent signature","Retain direct dependent package pairs and observed calls"].map(name=>({name,conclusion: "success"}));
	const job={id: 3,run_id: 2,head_sha: v,name: "Installed dependent two-argument signature in five npm hosts",labels: ["ubuntu-24.04"],status: "completed",conclusion: "success",run_attempt: 1,steps,started_at: "2026-12-08T00:00:00Z",completed_at: "2026-12-08T01:00:00Z"};
	const a={id: 4,name: "candidate-npm-direct-dependent-"+corpusCandidate+"-"+v,workflow_run: {id: 2,head_sha: v},expired: false,size_in_bytes: 200,digest: "sha256:"+"a".repeat(64),created_at: "2026-12-08T00:50:00Z"};
	checkDependentOrigin(run,job,a);
	for(const edit of [x=>{x[0].head_branch="ci/vo1224-npm-nested-records/"+v;},x=>{x[1].conclusion="cancelled";},x=>{x[0].run_attempt=2;},x=>{x[1].steps[4].conclusion="skipped";},x=>{x[2].workflow_run.id=5;},x=>{x[2].expired=true;}])
	{const input=structuredClone([run,job,a]);edit(input);assert.throws(()=>checkDependentOrigin(...input));}
});

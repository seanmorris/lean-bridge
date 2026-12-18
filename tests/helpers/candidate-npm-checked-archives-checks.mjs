/** @file Historical package controls exercise the new emitted TypeScript callers, never candidate coverage. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { runStrictNpmCaller } from "../../scripts/lib/candidate-ts-records.mjs";
import { checkNpmCheckedPackage,checkNpmCheckedRepeats } from "../../scripts/lib/candidate-npm-checked.mjs";
import { checkedCallbackContract,checkedCallbackArchive } from "../../scripts/lib/candidate-npm-checked-positions.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addNpmCheckedCells } from "../../scripts/lib/candidate-npm-checked-cells.mjs";
import { npmCheckedVerifier,npmCheckedRun,npmCheckedJob,checkNpmContractOrigin,checkedSteps } from "../../scripts/lib/candidate-npm-contract-origin.mjs";

const control={
	callbacksubtypes: "callback-subtype-browser-20261022/hosted/output/callback-subtype-browser-ci/records/ordinary"
	, callbackcheckedrecords: "callback-checked-record-browser-20261023/hosted/output/callback-checked-record-browser-ci/records/reviewed"
};
for(const [selection,dir] of Object.entries(control)) test("strict "+selection+" caller executes the original historical package",async t=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-npm-checked-control-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
	const handoff="docs/evidence/"+dir+"/handoff";
	const archive=execFileSync("git",["archive",corpusCandidate+":"+handoff],{maxBuffer: 16<<20});
	execFileSync("tar",["-x","-C",scratch],{input: archive});
	const accepted=await runStrictNpmCaller(scratch,selection);
	assert.match(accepted.emittedSha256,/^[a-f0-9]{64}$/u);assert.notEqual(accepted.sourceSha256,accepted.emittedSha256);
	const r=JSON.parse(await readFile(join(scratch,"component-package-receipt.json"))),reportPath=dir.slice(0,dir.lastIndexOf("/"));
	const report=JSON.parse(execFileSync("git",["show",corpusCandidate+":docs/evidence/"+reportPath+"/report.json"]));
	const build=report.builds[selection==="callbackcheckedrecords" ? 2 : 0],ir=execFileSync("tar",["-xOzf",join(scratch,r.package.archive),"package/metadata/binding-ir.json"]);
	checkNpmCheckedPackage(build,ir,r,accepted);
	assert.throws(()=>checkNpmCheckedPackage(build,ir,r,{...accepted,component: accepted.runtime}));
	const suite=selection==="callbacksubtypes" ? "callback-subtype" : "callback-checked-record",shape=suite.slice("callback-".length);
	const row={route: build.route,component: accepted.component,runtime: accepted.runtime,ir: sha256(ir),receipt: accepted.receiptSha256,binding: build.bindingIrSha256,typed: accepted};
	const facts=await checkedCallbackArchive(scratch,suite,row);
	assert.deepEqual([facts.shape,facts.positions],[shape,["callback-parameter","callback-result"]]);
	const broken=JSON.parse(ir);delete broken.declarations.find(d=>d.name==="makeClosure").source.extensions["lean-lang.org/export-contract"].result.callable.parameters[0].refinement;
	assert.throws(()=>checkedCallbackContract(suite,broken));
	const h=sha256("control"),p={report: h,verified: h},pass={tap: h,checks: p},cases=["ordinary","reviewed"].map(route=>{
		if(route===row.route) return {...row,contract: facts};
		return {...row,route,component: h,receipt: h,contract: facts,typed: {...row.typed,component: h,receiptSha256: h}};
	});
	const files=["scripts/check-"+suite+"-browser-ci.mjs","scripts/run-"+suite+"-browser-ci.sh","tests/"+suite+"-npm-browser.test.mjs",...["javascript.mjs","types.mts"].map(n=>"tests/fixtures/"+suite+"-consumers/"+n)];
	const inputs=Object.fromEntries(files.map(f=>[f,sha256(execFileSync("git",["show",corpusCandidate+":"+f]))]));
	const hosted={upload: 1,run: npmCheckedRun,job: npmCheckedJob,bytes: 100,attempt: 1,conclusion: "success",digest: "sha256:"+h};
	const data={schemaVersion: 1,candidate: corpusCandidate,verifier: npmCheckedVerifier,suite,scope: "installed-npm-"+suite,log: h,comparison: h,originals: {first: pass,second: pass},hosted,inputs,rows: cases};
	const collect=(m,v)=>{const b=canonicalJson(v),pin={sha256: sha256(b),voComment: 1,upload: 1,digest: hosted.digest};return addNpmCheckedCells(m,{candidate: corpusCandidate,npmCheckedCallbacks: {[suite]: pin}},()=>b);};
	const exact=new Map();assert.equal(collect(exact,data),20);assert.ok(exact.has("node-typescript/"+shape+"/reviewed-ir/callback-result"));assert.ok(!exact.has("node-typescript/"+shape+"/reviewed-ir/result"));
	for(const edit of [v=>{v.rows[1].typed.result.badArgument=false;},v=>{v.rows[0].contract.positions=["result"];},v=>v.rows.pop(),v=>{v.hosted.job=1;}])
	{const bad=structuredClone(data),m=new Map();edit(bad);assert.throws(()=>collect(m,bad));assert.equal(m.size,0);}
});

test("an ordinary rebuild cannot substitute for a second reviewed build",()=>{
	const row=(route,i)=>({route,component: "component-"+i,runtime: "shared"}),both=["ordinary","reviewed"].map(row);
	checkNpmCheckedRepeats([both,structuredClone(both)],"callback-subtype");
	assert.throws(()=>checkNpmCheckedRepeats([both],"callback-subtype"));
	const bad=structuredClone(both);bad[1].component=both[0].component;
	assert.throws(()=>checkNpmCheckedRepeats([both,bad],"callback-checked-record"));
	assert.throws(()=>checkNpmCheckedRepeats([both,both],"dependent-checked-record"));
});

test("a completed sibling suite or historical workflow cannot qualify the selected npm upload",()=>{
	const suite="callback-subtype",v=npmCheckedVerifier,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: npmCheckedRun,repository: repo,head_repository: repo,path: ".github/workflows/candidate-npm-corpus.yml",event: "create",head_sha: v,head_branch: "ci/vo1224-npm-checked/"+v,status: "completed",conclusion: "failure",run_attempt: 1};
	const names=["Check out verifier without retained packages","Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once","Identify installed tooling for the checked npm suites",checkedSteps[suite],"Retain "+suite+" originals"];
	const job={id: npmCheckedJob,name: "Installed Subtype and checked-record callbacks in five npm hosts",run_id: run.id,head_sha: v,labels: ["ubuntu-24.04"],run_attempt: 1,status: "completed",conclusion: "failure",steps: names.map(name=>({name,conclusion: "success"})),started_at: "2026-12-08T00:00:00Z",completed_at: "2026-12-08T01:00:00Z"};
	const a={id: 42,name: "candidate-npm-"+suite+"-"+corpusCandidate+"-"+v,workflow_run: {id: run.id,head_sha: v},expired: false,size_in_bytes: 1,digest: "sha256:"+sha256("example"),created_at: "2026-12-08T00:30:00Z"};
	checkNpmContractOrigin(suite,run,job,a);
	assert.throws(()=>checkNpmContractOrigin(suite,{...run,id: 48087342811},{...job,id: 147551311924},a));
	assert.throws(()=>checkNpmContractOrigin("callback-checked-record",run,job,a));
	assert.throws(()=>checkNpmContractOrigin(suite,run,{...job,steps: job.steps.filter(s=>s.name!==checkedSteps[suite])},a));
	assert.throws(()=>checkNpmContractOrigin(suite,{...run,head_branch: "master"},job,a));
});

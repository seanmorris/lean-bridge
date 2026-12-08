/** @file Exercise the strict clients on small archived npm controls; these are not new candidate receipts. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,readFile,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { checkInstalledNullPositions,npmContractArchive,npmContractSuites } from "../../scripts/lib/candidate-npm-contracts.mjs";
import { runStrictNpmCaller } from "../../scripts/lib/candidate-ts-records.mjs";
import { addNpmContractCells } from "../../scripts/lib/candidate-npm-contract-cells.mjs";
import { checkNpmContractOrigin,contractSteps,npmContractVerifier } from "../../scripts/lib/candidate-npm-contract-origin.mjs";
import { hostNullReviewedIr } from "./host-null-fixture.mjs";

const cases={"host-null": ["host-null-complete-20261029/hosted/javascript-browser","9d6f5582b7ed6a6f83930472887649a1aed1b86e94a92918859d0d198ef74e69"]
	, "optional-parameter": ["optional-parameter-hosted-20261029/hosted/npm","6b29ccc7190ec6fc912f44214e2be39b41055c8dc04ba319e4f758716d358bf8"]};
for(const [suite,[archive,original]] of Object.entries(cases))
	test(suite+" strict caller executes against both historical release archives",async t=>{
		const cfg=npmContractSuites[suite],caller=await readFile("tests/fixtures/"+cfg.caller,"utf8"),root=await mkdtemp(join(tmpdir(),"lb-contract-control-"));
		t.after(()=>rm(root,{recursive: true,force: true}));const zip=join(root,"control.zip");
		const raw=execFileSync("git",["show",corpusCandidate+":docs/evidence/"+archive+"/artifact.zip.parts/0000.part"],{maxBuffer: 8<<20});
		assert.equal(sha256(raw),original);await writeFile(zip,raw,{flag: "wx"});
		const facts=[];
		for(const r of ["ordinary-source","reviewed-ir"])
		{
			const d=join(root,r);await mkdir(d);const prefix=suite==="host-null" ? r : r.split("-")[0]+"/records/handoff";
			const get=n=>execFileSync("unzip",["-p",zip,prefix+"/"+n],{maxBuffer: 8<<20});
			const receipt="component-package-receipt.json",data=get(receipt),obj=JSON.parse(data);await writeFile(join(d,receipt),data);
			for(const p of [obj.runtime,obj.package]) await writeFile(join(d,p.archive),get(p.archive),{flag: "wx"});
			const f=await npmContractArchive(d,suite,caller,r),typed=await runStrictNpmCaller(d,cfg.name);
			assert.deepEqual([typed.receiptSha256,typed.component,typed.runtime,typed.declarationsSha256],[f.receipt,f.component,f.runtime,f.declarations]);
			assert.deepEqual(f.positions,suite==="host-null" ? ["parameter","result","field","callback-parameter","callback-result"] : ["signature"]);
			if(suite==="optional-parameter") await assert.rejects(npmContractArchive(d,suite,caller,r==="reviewed-ir" ? "ordinary-source" : "reviewed-ir"));
			const result=suite==="host-null" ? {checks: 39,rejections: 17,positions: 5,nestedOptionDistinct: true} : {checks: 27,rejections: 7};
			const browser=suite==="host-null" ? {browsers: {chromium: "1.0",firefox: "2.0",webkit: "3.0"}} : {browser: original};
			facts.push({path: r,...f,typed,result,...browser});
		}
		assert.notEqual(facts[0].component,facts[1].component);assert.equal(facts[0].runtime,facts[1].runtime);
		// Synthetic run metadata tests the join; it is never written to the ledger.
		const nullable=suite==="host-null",keys=nullable ? ["first","second"] : ["ordinary","reviewed"];
		const receipt={schemaVersion: 1
			, scope: "installed-npm-"+suite
			, candidate: corpusCandidate
			, verifier: npmContractVerifier
			, suite
			, hosted: {run: 1,job: 2,attempt: 1,conclusion: "success",upload: 3,digest: "sha256:"+original,bytes: raw.length}
			, test: sha256(await readFile("tests/"+cfg.test))
			, caller: sha256(caller)
			, log: original
			, comparison: original
			, originals: Object.fromEntries(keys.map(k=>[k,{report: original,tap: original,verified: original}]))
			, routes: facts};
		if(!nullable) receipt.checker=sha256(await readFile("scripts/check-optional-parameter-npm-ci.mjs"));
		const joinRows=(r,m,p={})=>{
			const bytes=JSON.stringify(r),pin={...receipt.hosted,voComment: 1,sha256: sha256(bytes),...p};
			return addNpmContractCells(m,{candidate: corpusCandidate,npmContracts: {[suite]: pin}},k=>{assert.equal(k,"npm-"+suite);return bytes;});
		};
		const good=new Map();assert.equal(joinRows(receipt,good),nullable ? 50 : 10);
		assert.ok(good.has("node-typescript/"+suite+"/reviewed-ir/"+(nullable ? "callback-result" : "signature")));
		assert.equal(addNpmContractCells(new Map(),{},()=>assert.fail()),0);
		const mutations=[
			r=>r.routes.pop()
			, r=>{r.routes[1].typed.sourceSha256=original;}
			, r=>{r.routes[1].positions=[];}
			, r=>{if(nullable) delete r.routes[1].browsers.webkit;else r.routes[1].result.rejections=0;}
		];
		for(const edit of mutations)
		{
			const altered=structuredClone(receipt),m=new Map();edit(altered);assert.throws(()=>joinRows(altered,m));assert.equal(m.size,0);
		}
		assert.throws(()=>joinRows(receipt,new Map(),{sha256: original}));
	});

test("a missing callback, misplaced null, wrong outer Option or unobserved field cannot prove the five positions",async()=>{
	const source=await readFile("tests/fixtures/host-null-consumers/npm.mjs","utf8"),ir=hostNullReviewedIr();
	for(const edit of [r=>r.declarations.pop(),r=>{r.types[0].fields[1].type=r.types[0].fields[2].type;},r=>{r.declarations.find(d=>d.name==="callHost").parameters[1].ownership="copy";}])
	{
		const copy=structuredClone(ir);edit(copy);assert.throws(()=>checkInstalledNullPositions(copy,source));
	}
	assert.throws(()=>checkInstalledNullPositions(ir,source.replace("check(value === null,","check(true,")));
});

test("a failed sibling does not erase good evidence or qualify a failed comparison",()=>{
	const full_name="seanmorris/lean-bridge",v=npmContractVerifier,run={id: 1
		, repository: {full_name}
		, head_repository: {full_name}
		, path: ".github/workflows/candidate-npm-corpus.yml"
		, event: "create"
		, head_sha: v
		, head_branch: "ci/vo1224-npm-contracts/"+v
		, status: "completed"
		, run_attempt: 1
		, conclusion: "failure"};
	const job={id: 2
		, head_sha: v
		, run_id: 1
		, status: "completed"
		, run_attempt: 1
		, conclusion: "failure"
		, name: "Installed nullable values and optional arguments in five npm hosts"
		, labels: ["ubuntu-24.04"]
		, started_at: "2026-12-08T00:00:00Z",completed_at: "2026-12-08T01:00:00Z"
		, steps: ["Check out verifier without retained packages"
			, "Check out the immutable PR candidate separately"
			, "Install the candidate's pinned build and browser tools"
			, "Build the locked engine and shared Wasm runtime once"
			, ...Object.values(contractSteps)
			, "Retain host-null originals"
			, "Retain optional-parameter originals"]
			.map(name=>({name,conclusion: name===contractSteps["host-null"] ? "failure" : "success"}))};
	const artifact=s=>({id: 3,name: "candidate-"+s+"-"+corpusCandidate+"-"+v,workflow_run: {id: 1,head_sha: v},expired: false,digest: "sha256:"+"a".repeat(64),size_in_bytes: 100,created_at: "2026-12-08T00:55:00Z"});
	const s="optional-parameter",a=artifact(s);
	checkNpmContractOrigin(s,run,job,a);
	assert.throws(()=>checkNpmContractOrigin("host-null",run,job,artifact("host-null")));
	assert.throws(()=>checkNpmContractOrigin(s,{...run,head_branch: "main"},job,a));
	assert.throws(()=>checkNpmContractOrigin(s,run,{...job,run_attempt: 2},a));
	assert.throws(()=>checkNpmContractOrigin(s,run,job,{...a,created_at: "2026-12-07T00:00:00Z"}));
	assert.throws(()=>checkNpmContractOrigin(s,run,job,artifact("host-null")));
});

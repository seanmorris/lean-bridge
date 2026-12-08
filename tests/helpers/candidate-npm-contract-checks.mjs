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
			facts.push(f);
		}
		assert.notEqual(facts[0].component,facts[1].component);assert.equal(facts[0].runtime,facts[1].runtime);
	});

test("a missing callback, misplaced null, wrong outer Option or unobserved field cannot prove the five positions",async()=>{
	const source=await readFile("tests/fixtures/host-null-consumers/npm.mjs","utf8"),ir=hostNullReviewedIr();
	for(const edit of [r=>r.declarations.pop(),r=>{r.types[0].fields[1].type=r.types[0].fields[2].type;},r=>{r.declarations.find(d=>d.name==="callHost").parameters[1].ownership="copy";}])
	{
		const copy=structuredClone(ir);edit(copy);assert.throws(()=>checkInstalledNullPositions(copy,source));
	}
	assert.throws(()=>checkInstalledNullPositions(ir,source.replace("check(value === null,","check(true,")));
});

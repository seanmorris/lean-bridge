/** @file Use historical handoffs to exercise the erasure checker without awarding release credit. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {addCallbackProofCells,callbackProofBrowsers,callbackProofContract,inspectProofHandoff} from "../../scripts/lib/candidate-npm-callback-proof.mjs";
import {readClosedPackageTarGz} from "./closed-package-tar.mjs";

const historical="docs/evidence/callback-checked-record-browser-20261023/hosted/output/callback-checked-record-browser-ci/records";
const blob=path=>execFileSync("git",["show",corpusCandidate+":"+path],{maxBuffer: 16<<20});
const lean=blob("tests/fixtures/onboarding/callback-checked-records/CallbackCheckedRecords.lean");
test("the candidate proof receipt cannot substitute the runtime, parent, payload or engine evidence",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
	const ledger=JSON.parse(read("ledger")),name="npm-callback-proof",original=JSON.parse(read(name)),exact=new Map();
	assert.equal(addCallbackProofCells(exact,ledger,read),20);
	assert.throws(()=>addCallbackProofCells(exact,ledger,read));assert.equal(exact.size,20);
	for(const edit of [
		r=>{r.parent=r.lean;}
		, r=>{r.rows[0].typed.runtime=r.rows[0].typed.component;}
		, r=>{r.rows[1].contract.payload.push("ordered");}
		, r=>{delete r.rows[1].passes.second.browsers["browser-worker"].versions.webkit;}
	]){
		const bad=structuredClone(original);edit(bad);const bytes=Buffer.from(canonicalJson(bad));
		const pin={...ledger,npmCallbackProof: {...ledger.npmCallbackProof,sha256: sha256(bytes)}},cells=new Map();
		assert.throws(()=>addCallbackProofCells(cells,pin,k=>k===name?bytes:read(k)));assert.equal(cells.size,0);
	}
});
for(const route of ["ordinary","reviewed"]) test("proof erasure in the actual "+route+" callback package; not a top-level proof result",async t=>{
	const d=await mkdtemp(join(tmpdir(),"lb-callback-proof-control-"));t.after(()=>rm(d,{recursive: true}));
	const path=historical+"/"+route+"/handoff";
	execFileSync("tar",["-x","-C",d],{input: execFileSync("git",["archive",corpusCandidate+":"+path],{maxBuffer: 16<<20})});
	const raw=blob(path+"/component-package-receipt.json"),rc=JSON.parse(raw),app=readClosedPackageTarGz(blob(path+"/"+rc.package.archive),{root: "package"});
	const bytes=app.get("metadata/binding-ir.json"),ir=JSON.parse(bytes);
	const row={receipt: sha256(raw),component: rc.package.sha256,runtime: rc.runtime.sha256,ir: sha256(bytes),binding: rc.bindingIrSha256,typed: {declarationsSha256: sha256(app.get("index.d.ts"))},contract: {sourceTree: rc.source.treeSha256}};
	const {contract}=await inspectProofHandoff(d,row,lean);
	assert.deepEqual(contract.positions,["callback-parameter","callback-result"]);assert.equal(contract.erased,"ordered");
	assert.throws(()=>callbackProofContract(ir,lean.toString().replace("ordered : lo ≤ hi","ordered : Bool")));
	for(const edit of [
		x=>x.types.find(t=>t.id===contract.record).fields.push({name: "ordered",type: {kind: "primitive",name: "bool"}})
		, x=>{x.types.find(t=>t.id===contract.record).fields[0].name="left";}
		, x=>{x.declarations.find(f=>f.name==="callHost").parameters=[];}
		, x=>{
			const fn=x.declarations.find(f=>f.name==="callHost"),callback=x.types.find(t=>t.id===fn.parameters[0].type.id);
			callback.callable.result.type={kind: "primitive",name: "nat"};
		}
	]){const bad=structuredClone(ir);edit(bad);assert.throws(()=>callbackProofContract(bad,lean));}
	await assert.rejects(inspectProofHandoff(d,{...row,component: "0".repeat(64)},lean));
	assert.equal(addCallbackProofCells(new Map(),{},()=>{throw new Error("read unpinned receipt");}),0);
});

test("original browser reports must execute both the installed record check and recovery on every engine",()=>{
	const report=JSON.parse(blob(historical+"/report.json")),route="ordinary",runs=report.routes[route].browsers,producer=report.producerCommit;
	assert.equal(Object.keys(callbackProofBrowsers(runs,route,producer)).length,3);
	for(const edit of [
		x=>{x[0].browser.executions=x[0].browser.executions.filter(e=>e.engine!=="webkit");}
		, x=>{x[1].browser.executions[0].observation.results.rejections--;}
		, x=>{x[2].browser.executions[0].observation.realm="window";}
		, x=>{x[0].browser.externalNetworkBlocked=false;}
	]){const bad=structuredClone(runs);edit(bad);assert.throws(()=>callbackProofBrowsers(bad,route,producer));}
});

/** @file Do not promote peer-only results, a summary with duplicate launches, or unexercised cells. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addJvmWorkerCells} from "../../scripts/lib/candidate-jvm-worker-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("the two JVM clients add eight object positions each; neither a peer nor a callback implies a field",()=>{
	const m=new Map();assert.equal(addJvmWorkerCells(m,ledger,read),16);
	for(const h of ["java","kotlin"])for(const route of ["ordinary-source","reviewed-ir"])for(const p of ["parameter","result","callback-parameter","callback-result"])assert.ok(m.has([h,"host-object",route,p].join("/")));
	assert.ok(![...m.keys()].some(k=>k.endsWith("/field")||k.endsWith("/signature")));
	assert.throws(()=>addJvmWorkerCells(m,ledger,read));assert.equal(addJvmWorkerCells(new Map(),{},read),0);
});
test("rehashed, swapped JARs, changed identities and a missing trial cannot enter the matrix",()=>{
	for(const mutate of [
		r=>{r.packs.peer.artifacts=r.packs.ordinary.artifacts;}
		, r=>r.passes.pop()
		, r=>r.calls.reviewed.consumers.pop()

		, r=>{r.sources["Installed.java"]=r.sources["InstalledKtClient.kt"];}
		, r=>r.packs.ordinary.contract.positions.push("field")
		, r=>{r.hosted.uploads.peer=r.hosted.uploads.ordinary;}
		, r=>{r.authors.reviewed=r.authors.ordinary;}]){
		const r=JSON.parse(read("jvm-workers"));mutate(r);const raw=Buffer.from(canonicalJson(r)),m=new Map();
		assert.throws(()=>addJvmWorkerCells(m,{...ledger,jvmWorkers: {...ledger.jvmWorkers,sha256: sha256(raw),hosted: r.hosted}},()=>raw));assert.equal(m.size,0);
		}
});

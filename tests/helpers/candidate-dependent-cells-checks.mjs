/** @file Negative controls for direct dependent evidence: a record, lost recovery, or missing host cannot qualify. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addDependentSignatureCells} from "../../scripts/lib/candidate-dependent-cells.mjs";

const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("proof of a bounded argument cannot substitute for a finite generic, implicit binder or selected dictionary",()=>{
	const ledger=JSON.parse(read("ledger")),original=JSON.parse(read("npm-direct-dependent"));
	assert.equal(addDependentSignatureCells(new Map(),{...ledger,npmSpecializations: undefined},()=>assert.fail("read an unpinned specialization"),true),0);
	const wrong=structuredClone(original);
	wrong.scope="installed-npm-specializations";wrong.verifier="834a27bfe149091732586e953699f617fc7208e8";
	wrong.hosted.run=48114118021;wrong.hosted.job=147646758912;
	const bytes=Buffer.from(canonicalJson(wrong)),pin={...ledger.npmDirectDependent,sha256: sha256(bytes)},map=new Map();
	assert.throws(()=>addDependentSignatureCells(map,{...ledger,npmSpecializations: pin},()=>bytes,true));
	assert.equal(map.size,0);
});
test("only real installed closed specializations across all five hosts qualify",()=>{
	const ledger=JSON.parse(read("ledger")),name="npm-specializations",exact=new Map();
	assert.equal(addDependentSignatureCells(exact,ledger,read,true),30);assert.throws(()=>addDependentSignatureCells(exact,ledger,read,true));
	for(const alter of [r=>{r.rows[0].typed.result.selected=0;},r=>{delete r.rows[1].browsers["browser-worker"].engines.firefox;},r=>{r.rows[0].node.relocated=false;},r=>{r.comparison="0".repeat(64);},r=>{r.log="0".repeat(64);}])
	{
		const r=JSON.parse(read(name));alter(r);const b=canonicalJson(r),m=new Map(),pin={...ledger.npmSpecializations,sha256: sha256(b)};
		assert.throws(()=>addDependentSignatureCells(m,{...ledger,npmSpecializations: pin},()=>b,true));assert.equal(m.size,0);
	}
});
test("five installed consumers × two routes qualify ten direct dependent signatures and nothing else",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map();assert.equal(addDependentSignatureCells(m,ledger,read),10);assert.throws(()=>addDependentSignatureCells(m,ledger,read));
	assert.deepEqual([...m.keys()].sort(),["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"].flatMap(p=>["ordinary-source","reviewed-ir"].map(r=>p+"/dependent/"+r+"/signature")).sort());
	for(const alter of [r=>{r.rows[1].contract.boundParameter=1;},r=>{r.rows[0].contract.export="lean:DependentRecords.dependentTotal";},r=>r.rows[1].typed.result.recoveries.pop(),r=>{r.rows[1].typed.component=r.rows[0].component;},r=>{r.rows[0].node.relocated=false;},r=>{r.rows[0].browsers["browser-worker"].phases--;},r=>{delete r.rows[1].browsers["browser-react"].engines.webkit;},r=>{r.rows.reverse();},r=>{r.hosted.conclusion="failure";},r=>{r.rows[1].receipt=r.rows[0].receipt;r.rows[1].typed.receiptSha256=r.rows[0].receipt;},r=>{delete r.sources["DependentSignatures.lean"];}])
	{
		const r=JSON.parse(read("npm-direct-dependent"));alter(r);const b=canonicalJson(r),out=new Map();
		assert.throws(()=>addDependentSignatureCells(out,{...ledger,npmDirectDependent: {...ledger.npmDirectDependent,sha256: sha256(b)}},()=>b));assert.equal(out.size,0);
	}
});

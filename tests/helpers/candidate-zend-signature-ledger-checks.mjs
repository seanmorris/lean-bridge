import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addZendSignatureCells,zendSignatureKeys} from "../../scripts/lib/candidate-zend-signature-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("credit exactly the successful PHP-Wasm suites; overlap cannot partly alter the ledger",()=>{
	const m=new Map(),want=["optional-parameter","dependent","generic","implicit","instance"].flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>"php-wasm/"+s+"/"+r+"/signature")).sort();
	assert.equal(addZendSignatureCells(m,{},()=>assert.fail()),0);assert.equal(addZendSignatureCells(m,ledger,read),10);assert.deepEqual([...m.keys()].sort(),want);
	const existing=new Map([[want.at(-1),"prior"]]);assert.throws(()=>addZendSignatureCells(existing,ledger,read));assert.deepEqual([...existing],[[want.at(-1),"prior"]]);
});
for(const [id,pin] of [["defaults","zendDefaultsSignature"],["dependent","zendDependentSignature"],["specializations","zendFiniteSignatures"]]){
	test(id+" requires four original trials, matching coordinates, every launch and independently pinned evidence",()=>{
		const name="zend-"+id;const edits=[
			r=>{r.routes["ordinary-source"].trials.first.clients["php-wasm"].rows[1].executions.pop();},
			r=>{r.routes["reviewed-ir"].trials.first.clients["php-wasm"].rows[0].executions[1].observation.word_bits=64;},
			r=>{r.routes["reviewed-ir"].packages.zend.coordinates.component.name="substitute";},
			r=>{r.routes["ordinary-source"].trials.second.release.contract={};},
			r=>{r.hosted.uploads["reviewed-ir"].id=r.hosted.uploads["ordinary-source"].id;},
			r=>{r.routes["ordinary-source"].trials.second=r.routes["ordinary-source"].trials.first;}
		];for(const edit of edits){const x=JSON.parse(read(name));edit(x);assert.throws(()=>zendSignatureKeys(x,id));}
		const x=JSON.parse(read(name));x.log="a".repeat(64);const b=Buffer.from(canonicalJson(x)),m=new Map();
		assert.throws(()=>addZendSignatureCells(m,{...ledger,[pin]:{...ledger[pin],log:x.log,sha256:sha256(b)}},n=>n===name?b:read(n)));assert.equal(m.size,0);
	});
}

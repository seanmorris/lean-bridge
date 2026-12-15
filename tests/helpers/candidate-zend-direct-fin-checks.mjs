/** @file The 12 ways to invoke each wasm32 PHP caller must agree, and only count once. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addZendDirectFinCells} from "../../scripts/lib/candidate-zend-direct-fin-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("both installed PHP-Wasm author routes qualify the direct parameter and result exactly once",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map();assert.equal(addZendDirectFinCells(m,ledger,read),4);
	assert.deepEqual([...m.keys()],["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","result"].map(pos=>"php-wasm/fin/"+r+"/"+pos)));
	assert.throws(()=>addZendDirectFinCells(m,ledger,read));
});
test("dropping a PHP execution mode, changing word size, repeating a trial or changing the locks voids the receipt",()=>{
	const ledger=JSON.parse(read("ledger")),original=JSON.parse(read("zend-direct-fin"));
	const rows=r=>r.originals[0].clients["php-wasm"].rows;
	for(const change of [
		r=>{rows(r)[1].executions.pop();}
		, r=>{rows(r)[0].executions[0].observation.word_bits=64;}

		, r=>{rows(r)[1].record=rows(r)[0].record;}
		, r=>{r.originals[1]=r.originals[0];}
		, r=>{r.packages.zend.locks.runtime=r.packages.zend.locks.api;}]) {
		const receipt=structuredClone(original),r=receipt.routes["reviewed-ir"];change(r);
		const raw=Buffer.from(canonicalJson(receipt)),p=ledger.zendDirectFin,m=new Map();
		assert.throws(()=>addZendDirectFinCells(m,{...ledger,zendDirectFin: {...p,receipt: sha256(raw),packageFacts: {...p.packageFacts,"reviewed-ir": sha256(canonicalJson({release: r.release,packages: r.packages}))}}},()=>raw));
		assert.equal(m.size,0);
		}
});

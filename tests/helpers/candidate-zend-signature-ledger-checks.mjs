/** @file Count the public PHP-Wasm Subtype parameter and result on each author route. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addZendSignatureCells,zendSignatureKeys} from "../../scripts/lib/candidate-zend-signature-cells.mjs";
import {addZendSubtypeCells,zendSubtypeKeys} from "../../scripts/lib/candidate-zend-subtype-cells.mjs";
import {addZendPacketCells,zendPacketKeys} from "../../scripts/lib/candidate-zend-packet-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("direct PHP-Wasm Subtype receipts count only the public parameter and result for each author route",()=>{
	const expected=["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","result"].map(pos=>["php-wasm","subtype",route,pos].join("/")));
	const receipt=JSON.parse(read("zend-subtype"));assert.deepEqual(zendSubtypeKeys(receipt),expected);
	const map=new Map();assert.equal(addZendSubtypeCells(map,{},()=>assert.fail()),0);
	assert.equal(addZendSubtypeCells(map,ledger,read),4);assert.deepEqual([...map.keys()],expected);
	const occupied=new Map([[expected.at(-1),"existing"]]);assert.throws(()=>addZendSubtypeCells(occupied,ledger,read));assert.equal(occupied.size,1);
	for(const edit of [
		r=>{r.routes["reviewed-ir"].trials.second.release.contract["Subtypes.pad"].result.constructor="Subtypes.checkedEven";}
		, r=>{r.routes["ordinary-source"].trials.first.clients["php-wasm"].rows[1].executions.pop();}
		, r=>{r.routes["reviewed-ir"].trials.first.clients["php-wasm"].rows[0].source=r.routes["ordinary-source"].group.bounds["php-wasm"];}
		, r=>{r.scope="installed-php-wasm-signatures";}
		, r=>{r.hosted.job=148489919433;}
	]){
		const broken=structuredClone(receipt);edit(broken);assert.throws(()=>zendSubtypeKeys(broken));
	}
	const wrong=structuredClone(ledger);wrong.zendDirectSubtype.verification.artifact=16310253526;
	assert.throws(()=>addZendSubtypeCells(new Map(),wrong,read));
});
test("each successful Zend packet field counts once per author, never once per launch or retry",()=>{
	const m=new Map(),expected=["alias","list","variant"].flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>"php-wasm/"+s+"/"+r+"/field"));
	assert.equal(addZendPacketCells(m,{},()=>assert.fail()),0);assert.equal(addZendPacketCells(m,ledger,read),6);assert.deepEqual([...m.keys()].sort(),expected);
	const old=new Map([[expected[5],"existing"]]);assert.throws(()=>addZendPacketCells(old,ledger,read));assert.deepEqual([...old],[[expected[5],"existing"]]);
	const variantOnly={...ledger};delete variantOnly.zendPacketAliases;assert.equal(addZendPacketCells(new Map(),variantOnly,read),4);
	const name="zend-packet-aliases";for(const edit of [r=>{r.rows[0].calls[0]=r.rows[0].calls[1];},r=>{r.packages["reviewed-ir"].coordinates.component.version="2.0.0";},r=>{r.rows[1].packet.members[0].member="other";}])
{
		const r=JSON.parse(read(name));edit(r);r.comparison=sha256(canonicalJson({candidate: r.candidate,verifier: r.verifier,suite: r.suite,test: r.test,rows: r.rows}));
		assert.throws(()=>zendPacketKeys(r,"aliases"));
}
});
test("a substituted variant library, wrong member, lost launch, or the original failed job cannot justify the retry",()=>{
	for(const mutate of [
		r=>{delete r.packages["ordinary-source"].libs[Object.keys(r.packages["ordinary-source"].libs)[0]];}
		, r=>{r.rows[0].packet.members[1].shape="variant";}
		, r=>{r.rows[1].calls.pop();}
		, r=>{r.rows[1].installed.checks=100;},r=>{r.hosted.job=148313525601;}
	]){
		const r=JSON.parse(read("zend-packet-variants"));mutate(r);r.comparison=sha256(canonicalJson({candidate: r.candidate,verifier: r.verifier,suite: r.suite,test: r.test,rows: r.rows}));
		assert.throws(()=>zendPacketKeys(r,"variants"));
	}
});
test("credit exactly the successful PHP-Wasm suites; overlap cannot partly alter the ledger",()=>{
	const m=new Map(),want=["optional-parameter","dependent","generic","implicit","instance"].flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>"php-wasm/"+s+"/"+r+"/signature")).sort();
	assert.equal(addZendSignatureCells(m,{},()=>assert.fail()),0);assert.equal(addZendSignatureCells(m,ledger,read),10);assert.deepEqual([...m.keys()].sort(),want);
	const existing=new Map([[want.at(-1),"prior"]]);assert.throws(()=>addZendSignatureCells(existing,ledger,read));assert.deepEqual([...existing],[[want.at(-1),"prior"]]);
});
for(const [id,pin] of [["defaults","zendDefaultsSignature"],["dependent","zendDependentSignature"],["specializations","zendFiniteSignatures"]])
{
	test(id+" requires four original trials, matching coordinates, every launch and independently pinned evidence",()=>{
		const name="zend-"+id;const edits=[
			r=>{r.routes["ordinary-source"].trials.first.clients["php-wasm"].rows[1].executions.pop();}
			, r=>{r.routes["reviewed-ir"].trials.first.clients["php-wasm"].rows[0].executions[1].observation.word_bits=64;}
			, r=>{r.routes["reviewed-ir"].packages.zend.coordinates.component.name="substitute";}
			, r=>{r.routes["ordinary-source"].trials.second.release.contract={};}
			, r=>{r.hosted.uploads["reviewed-ir"].id=r.hosted.uploads["ordinary-source"].id;}
			, r=>{r.routes["ordinary-source"].trials.second=r.routes["ordinary-source"].trials.first;}
		];for(const edit of edits)
{const x=JSON.parse(read(name));edit(x);assert.throws(()=>zendSignatureKeys(x,id));}
		const x=JSON.parse(read(name));x.log="a".repeat(64);const b=Buffer.from(canonicalJson(x)),m=new Map();
		assert.throws(()=>addZendSignatureCells(m,{...ledger,[pin]: {...ledger[pin],log: x.log,sha256: sha256(b)}},n=>n===name?b:read(n)));assert.equal(m.size,0);
	});
}

/** @file Count public Packet fields once across the JVM installations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addJvmPacketFields,jvmPacketKeys} from "../../scripts/lib/candidate-jvm-packet-cells.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("jvm-packet-fields")),ledger=JSON.parse(read("ledger"));
test("only public JVM packet field positions are accepted, atomically and once",()=>{
	const result=new Map();assert.equal(addJvmPacketFields(result,{},()=>assert.fail()),0);
	assert.equal(addJvmPacketFields(result,ledger,read),12);
	const expected=["java","kotlin"].flatMap(h=>["alias","list","variant"].flatMap(s=>["ordinary-source","reviewed-ir"].map(p=>[h,s,p,"field"].join("/"))));
	assert.deepEqual([...result.keys()].sort(),expected.sort());assert.throws(()=>addJvmPacketFields(result,ledger,read));
	const partial=new Map([[jvmPacketKeys(r).at(-1),"existing"]]);assert.throws(()=>addJvmPacketFields(partial,ledger,read));assert.equal(partial.size,1);
});
test("both original passes, authorized compiler controls, source paths and pinned hosted bytes are necessary",()=>{
	for(const change of [
		x=>{delete x.suites.aliases.originals.second;}
		, x=>{x.suites.variants.originals.first.test=x.suites.aliases.originals.first.test;}

		, x=>{x.hosted.uploads["variants-control"].id=x.hosted.uploads["aliases-control"].id;}
		, x=>{x.hosted.attempt=2;}
		, x=>{x.suites.aliases.routes["reviewed-ir"]=x.suites.aliases.routes["ordinary-source"];}
		, x=>{x.suites.variants.routes["reviewed-ir"].callers.kotlin.launches=1;}]){
		const wrong=structuredClone(r);change(wrong);assert.throws(()=>jvmPacketKeys(wrong));
		}
	const wrong=structuredClone(r);wrong.suites.aliases.originals.first.tap="c".repeat(64);
	const raw=Buffer.from(canonicalJson(wrong)),out=new Map();assert.throws(()=>addJvmPacketFields(out,{...ledger,jvmPacketFields: {...ledger.jvmPacketFields,sha256: sha256(raw)}},()=>raw));
	assert.equal(out.size,0);
});

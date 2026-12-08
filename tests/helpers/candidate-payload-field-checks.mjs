/** @file Field-level evidence controls for the installed Structured.Payload callers. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addPayloadFieldCells,checkPayloadFieldSource,checkPayloadFieldTypes } from "../../scripts/lib/candidate-structured-payload-fields.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { jvmStructuredCallableConsumer } from "./jvm-structured-callable-fixture.mjs";

const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
const name="structured-payload-fields",ledger=JSON.parse(read("ledger")),file=k=>readFileSync(new URL("../fixtures/structured-callable-consumers/"+k,import.meta.url),"utf8");

test("comparison of actual fields must be present in the installed caller",()=>{
	for(const [host,source,values,witness] of [
		["java",jvmStructuredCallableConsumer("java"),"","field.getAccessor().invoke(actual)"]
		, ["kotlin",jvmStructuredCallableConsumer("kotlin"),"","it.get(actual)"]
		, ["dotnet",file("dotnet.cs"),file("dotnet-values.cs"),"result.Count"]
		, ["rust",file("rust.rs"),"","assert_eq!(actual, expected)"]
	]){
		assert.equal(checkPayloadFieldSource(host,source,values).source,sha256(source));
		assert.throws(()=>checkPayloadFieldSource(host,source.replaceAll(witness,"unobserved"),values));
	}
});

test("both record fields and the exact callback signature are required",()=>{
	const ir=structuredCallableReviewedIr(),rec=x=>x.types.find(t=>t.id==="lean:Structured.Payload");
	assert.deepEqual(checkPayloadFieldTypes(ir).fields.map(f=>f.name),["text","count"]);
	for(const change of [
		x=>{rec(x).fields.find(f=>f.name==="count").type.name="int";}
		, x=>{rec(x).fields=rec(x).fields.filter(f=>f.name!=="text");}
		, x=>{x.declarations.find(d=>d.id==="lean:Structured.callRecord").parameters[1].type.id="lean:Structured.Payload";}
	]){
		const mutated=structuredClone(ir);change(mutated);assert.throws(()=>checkPayloadFieldTypes(mutated));
	}
});

test("the join credits 16 missing fields and rejects overlap or substituted archives and callers atomically",()=>{
	const exact=new Map();assert.equal(addPayloadFieldCells(exact,{},()=>assert.fail("unpinned read")),0);
	assert.equal(addPayloadFieldCells(exact,ledger,read),16);
	assert.deepEqual([...new Set([...exact.keys()].map(id=>id.split("/")[1]))].sort(),["nat","string"]);
	const prior=new Map(exact);assert.throws(()=>addPayloadFieldCells(exact,ledger,read));assert.deepEqual(exact,prior);
	for(const change of [
		r=>{r.bases["cargo-corpus"].routes.pop();}
		, r=>{r.bases["nuget-corpus"].routes[0].callers.dotnet.values=sha256("substitute");}
		, r=>{r.bases["jvm-structured-corpus"].routes[0].callers.kotlin=r.bases["jvm-structured-corpus"].routes[0].callers.java;}
		, r=>{r.bases["nuget-corpus"].routes[0].archive=r.bases["nuget-corpus"].routes[1].archive;}
		, r=>{r.lean=sha256("different source");}
	]){
		const receipt=JSON.parse(read(name));change(receipt);const changed=canonicalJson(receipt);
		const pin={...ledger,structuredPayloadFields: {...ledger.structuredPayloadFields,sha256: sha256(changed)}},cells=new Map();
		assert.throws(()=>addPayloadFieldCells(cells,pin,k=>k===name ? changed : read(k)));assert.equal(cells.size,0);
	}
});

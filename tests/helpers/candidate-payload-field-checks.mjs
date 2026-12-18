/** @file Field-level evidence controls for the installed Structured.Payload callers. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addPayloadFieldCells,checkPayloadFieldSource,checkPayloadFieldTypes } from "../../scripts/lib/candidate-structured-payload-fields.mjs";
import { addJvmArrayFieldCells,checkJvmArrayField } from "../../scripts/lib/candidate-jvm-array-field.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { jvmStructuredCallableConsumer } from "./jvm-structured-callable-fixture.mjs";

const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
const name="structured-payload-fields",ledger=JSON.parse(read("ledger")),file=k=>readFileSync(new URL("../fixtures/structured-callable-consumers/"+k,import.meta.url),"utf8");

test("the named JVM array requires typed public access, element comparison and empty values",()=>{
	const ir=structuredCallableReviewedIr(),r=JSON.parse(read("jvm-array-field"));
	for(const [h,term] of [["java","same(Array.get(expected, index)"],["kotlin","repeat(length) { same(ReflectArray.get(expected, it)"]])
	{
		const source=jvmStructuredCallableConsumer(h),api=r.routes[0].callers[h].api;
		assert.equal(checkJvmArrayField(ir,h,source,api),api);
		assert.throws(()=>checkJvmArrayField(ir,h,source,api.replace("[]","")));
		assert.throws(()=>checkJvmArrayField(ir,h,source.replace(term,"skipped"),api));
		const empty=h==="java" ? "new Option<?>[0]" : "emptyArray()";
		assert.throws(()=>checkJvmArrayField(ir,h,source.replaceAll(empty,"null"),api));
		const changed=structuredClone(ir),field=changed.types.find(x=>x.id==="lean:Structured.Payload").fields.find(x=>x.name==="rows");
		field.type=field.type.arguments[0];assert.throws(()=>checkJvmArrayField(changed,h,source,api));
	}
});

test("the original JVM replay grants four array fields, not nested Option or String fields",()=>{
	const key="jvm-array-field",m=new Map();assert.equal(addJvmArrayFieldCells(m,{},()=>assert.fail()),0);
	assert.equal(addJvmArrayFieldCells(m,ledger,read),4);
	assert.deepEqual([...m.keys()].sort(),["java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(p=>[h,"array",p,"field"].join("/"))));
	const prior=new Map(m);assert.throws(()=>addJvmArrayFieldCells(m,ledger,read));assert.deepEqual(m,prior);
	for(const edit of [r=>r.routes.pop(),r=>{r.routes[1].callers.kotlin=r.routes[1].callers.java;},r=>{r.field.type=r.field.type.arguments[0];},r=>{r.routes[0].archive=r.routes[1].archive;}])
	{
		const r=JSON.parse(read(key));edit(r);const bytes=canonicalJson(r),l={...ledger,jvmArrayField: {...ledger.jvmArrayField,sha256: sha256(bytes)}},cells=new Map();
		assert.throws(()=>addJvmArrayFieldCells(cells,l,k=>k===key ? bytes : read(k)));assert.equal(cells.size,0);
	}
});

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

/** @file Distinguish demonstrated recursive call positions from fields, erased callbacks and unexercised boundaries. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {jvmRecursivePositions} from "../../scripts/lib/candidate-jvm-recursive.mjs";
import {addJvmRecursiveCells} from "../../scripts/lib/candidate-jvm-recursive-cells.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";

const source=p=>readFileSync(new URL("../fixtures/structured-callable-consumers/"+p+"-recursive."+(p==="java"?"java":"kt"),import.meta.url),"utf8");
const review=nativeRecursiveCallableReviewedIr(),positions=["parameter","result","callback-parameter","callback-result"];
test("the genuine Maven receipt counts sixteen positions and rejects duplicate or substituted evidence",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),map=new Map();
	assert.equal(addJvmRecursiveCells(map,ledger,read),16);assert.equal(map.size,16);
	assert.ok([...map.keys()].every(k=>!k.endsWith("/field")));assert.throws(()=>addJvmRecursiveCells(map,ledger,read));
	for(const mutate of [
		row=>{row.callers.java.positions.push("field");}
		, row=>{row.callers.kotlin.refusals=0;}
		, row=>{row.callers.java.program=row.callers.kotlin.program;}
		, row=>{row.tree="0".repeat(64);}
		, row=>{row.observations.java=row.observations.kotlin;}
	]) {
		const r=JSON.parse(read("jvm-recursive"));mutate(r.routes[1]);const raw=Buffer.from(canonicalJson(r));
		const meta=structuredClone(ledger),untouched=new Map();meta.jvmRecursive.sha256=sha256(raw);
		assert.throws(()=>addJvmRecursiveCells(untouched,meta,()=>raw));assert.equal(untouched.size,0);
	}
});
test("recursive positions require a genuine recursive tree on both sides of the callback",()=>{
	for(const host of ["java","kotlin"]) assert.deepEqual(jvmRecursivePositions(review,host,source(host)),positions);
	const sourceJava=source("java");
	for(const change of [
		t=>{t.cases[1].fields[0].type.arguments[0]={kind: "primitive",name: "nat"};}
		, (t,d)=>{d.parameters[0].type={kind: "named",id: "lean:Structured.Packet"};}
		, (t,d)=>{d.result.type={kind: "primitive",name: "unit"};}
		, (t,d,c)=>{c.callable.parameters[0].type={kind: "primitive",name: "bool"};}
		, (t,d,c)=>{c.callable.result.type={kind: "primitive",name: "bool"};}
		, (t,d)=>{d.parameters[1].ownership="copy";}
	]) {
		const graph=structuredClone(review),method=graph.declarations.find(d=>d.name==="callRecursive");
		change(graph.types.find(t=>t.id==="lean:Structured.Tree"),method,graph.types.find(t=>t.id===method.parameters[1].type.id));
		assert.throws(()=>jvmRecursivePositions(graph,"java",sourceJava));
	}
});

test("recursive receipt requires the matching public caller, changed result and rejected boundaries",()=>{
	for(const host of ["java","kotlin"])
	{
		const src=source(host),java=host==="java";
		for(const marker of java?["return replacement;","check(actual.equals(replacement));","Api.callRecursive(cyclic,","Api.makeRecursive(tooDeep)","check(error == marker);"]:["System.gc(); replacement","verify(actual == replacement)","Api.callRecursive(cyclic)","Api.makeRecursive(deep)","verify(error === marker)"])
		{assert.ok(src.includes(marker));assert.throws(()=>jvmRecursivePositions(review,host,src.replaceAll(marker,"")));}
		assert.throws(()=>jvmRecursivePositions(review,java?"kotlin":"java",src));
	}
});

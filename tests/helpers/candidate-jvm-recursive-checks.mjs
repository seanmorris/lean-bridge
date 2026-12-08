/** @file Distinguish demonstrated recursive call positions from fields, erased callbacks and unexercised boundaries. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {jvmRecursivePositions} from "../../scripts/lib/candidate-jvm-recursive.mjs";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";

const source=p=>readFileSync(new URL("../fixtures/structured-callable-consumers/"+p+"-recursive."+(p==="java"?"java":"kt"),import.meta.url),"utf8");
const review=nativeRecursiveCallableReviewedIr(),positions=["parameter","result","callback-parameter","callback-result"];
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

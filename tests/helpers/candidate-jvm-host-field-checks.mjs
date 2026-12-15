/** @file Require a closed Maven resolution for each JVM host-field client. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkJvmFieldInstall,componentPath} from "../../scripts/lib/candidate-jvm-host-field-archive.mjs";
import {callbackJvmLibraries} from "../../scripts/lib/candidate-callback-maven-mirror.mjs";
import {hostFieldContract} from "../../scripts/lib/candidate-host-record-inputs.mjs";
const h="0".repeat(64),pack={jar: h,pom: "1".repeat(64)};
const base={
	closure: {[componentPath+".jar"]: h,...callbackJvmLibraries}
	, resolvedPom: pack.pom
	, rejections: ["WrongMeter.java","WrongMeter.kt"]
	, sourceFree: true
	, offline: true
	, secondMove: true
	, compilerFree: true
	, classes: {"Installed.class": h,"InstalledKt.class": h}
	, observations: {Installed: "Java: original meters, copied arrays, checked Nat, partial-result cleanup, retained closure and final release"
		, InstalledKt: "Kotlin: original meters, property copies, wide Nat, retained choose and independent disposal"}};
test("a JAR on a classpath is not evidence of a closed Maven resolution and two independently executed languages",()=>{
	checkJvmFieldInstall(pack,base);
	for(const change of [
		r=>{delete r.closure[Object.keys(callbackJvmLibraries)[0]];}
		, r=>{r.closure["stale/extra.jar"]=h;}

		, r=>{r.closure[componentPath+".jar"]="2".repeat(64);}
		, r=>{r.resolvedPom=h;}
		, r=>{r.secondMove=false;}
		, r=>{r.rejections.pop();}
		, r=>{delete r.classes["InstalledKt.class"];}
		, r=>{r.observations.InstalledKt=r.observations.Installed;}]){
		const r=structuredClone(base);change(r);assert.throws(()=>checkJvmFieldInstall(pack,r));
		}
});
test("the field contract requires the JVM box identity and both leased object fields",()=>{
	const field=name=>({name,mutability: "immutable",type: {kind: "named",id: "host:meter.Box"}});
	const model={schemaVersion: 4
	, types: [{id: "lean:Gauge.Pair",kind: "record",representation: "owned",aggregate: {ownership: "lease"},fields: ["lead","sample","sequence","spare"].map(field)}
		, {id: "host:meter.Box",kind: "resource",representation: "identity",host: {targets: ["jvm"]}}]
		, declarations: [{source: {declaration: "Gauge.flip"},parameters: [{ownership: "borrow"}],result: {ownership: "lease"}}]};
	assert.deepEqual(hostFieldContract(model,"jvm").fields,["lead","spare"]);
	assert.throws(()=>hostFieldContract(model,"dotnet"));model.types[0].fields[3].type={kind: "primitive",name: "nat"};assert.throws(()=>hostFieldContract(model,"jvm"));
});

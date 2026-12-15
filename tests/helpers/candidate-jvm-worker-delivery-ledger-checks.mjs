/** @file Check the worker evidence for four asynchronous JVM cursor cases. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addJvmDeliveryCells,jvmDeliveryKeys} from "../../scripts/lib/candidate-jvm-worker-delivery-cells.mjs";
import {addJvmCursorCells} from "../../scripts/lib/candidate-jvm-cursor-cells.mjs";
import {jvmCursorContract,jvmCursorSources} from "../../scripts/lib/candidate-jvm-worker-cursors.mjs";
const read=s=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+s+".json",import.meta.url)),r=JSON.parse(read("jvm-worker-delivery")),donor=JSON.parse(read("jvm-workers")),ledger=JSON.parse(read("ledger"));
test("separate proof for the four async cursor cases requires both authenticated workers and leaves duplicates untouched",()=>{
	const keys=["java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(s=>h+"/async-iterator/"+s+"/signature")).sort(),m=new Map();
	assert.equal(addJvmCursorCells(m,{},()=>assert.fail()),0);assert.equal(addJvmCursorCells(m,ledger,read),4);assert.deepEqual([...m.keys()].sort(),keys);
	const occupied=new Map([[keys.at(-1),"original"]]);assert.throws(()=>addJvmCursorCells(occupied,ledger,read));assert.deepEqual([...occupied],[[keys.at(-1),"original"]]);
	const name="jvm-async-iterators";for(const edit of [x=>{x.routes.reviewed=x.routes.ordinary;},x=>{x.routes.ordinary.trials[0].clients.kotlin=x.routes.ordinary.trials[0].clients.java;},x=>{x.routes.reviewed.sites[0].mode="iterator";}])
{
		const x=JSON.parse(read(name));edit(x);const b=Buffer.from(canonicalJson(x)),empty=new Map();
		assert.throws(()=>addJvmCursorCells(empty,{...ledger,jvmAsyncIterators: {...ledger.jvmAsyncIterators,sha256: sha256(b)}},s=>s===name?b:read(s)));assert.equal(empty.size,0);
}
	for(const key of ["jvmWorkerDelivery","jvmWorkers"])
{const empty=new Map();assert.throws(()=>addJvmCursorCells(empty,{...ledger,[key]: {sha256: "f".repeat(64)}},read));assert.equal(empty.size,0);}
});
test("missing a real JVM pull, typed failure or exhaustion is not a cursor witness",()=>{
	const get=f=>readFileSync(new URL("../fixtures/jvm-host-workers/"+f,import.meta.url));jvmCursorSources(get);
	for(const [file,lost] of [["Installed.java","get(sink.first)==x"],["InstalledKtClient.kt","cold.single()===x"],["Jobs.lean",".ok none"]])
{
		assert.throws(()=>jvmCursorSources(f=>f===file?get(f).toString().replace(lost,"other"):get(f)));
}
	const path=process.env.LEAN_BRIDGE_JVM_CURSOR_HANDOFF;
	if(path)
{
		const ir=JSON.parse(readFileSync(path+"/binding-ir.json")),e=JSON.parse(readFileSync(path+"/host-export-evidence.json"));
		assert.equal(jvmCursorContract(ir,e).length,2);
		for(const fn of [d=>{d.resultMode="iterator";},d=>{d.source.extensions["lean-bridge.dev/pull-protocol"].next="Jobs.close";},d=>{d.failure.errors=[];}])
{
			const x=structuredClone(ir);fn(x.declarations.find(d=>d.source.declaration==="Jobs.boxes"));assert.throws(()=>jvmCursorContract(x,e));
}
}
});
test("only five worker signatures per author and JVM host come from this separate installed-client job",()=>{
	const m=new Map();assert.equal(addJvmDeliveryCells(m,ledger,read),20);assert.equal(new Set([...m.keys()].map(k=>k.split("/")[1])).size,5);
	assert.ok([...m.keys()].every(k=>!k.includes("iterator")&&!k.includes("host-object")&&k.endsWith("/signature")));
	const already=new Map([[jvmDeliveryKeys(r,donor).at(-1),"previous"]]);assert.throws(()=>addJvmDeliveryCells(already,ledger,read));assert.equal(already.size,1);
});
test("a legitimate group cannot be attributed to the other package, language, or compiler-free runtime",()=>{
	for(const edit of [
		x=>{x.report.groups.reviewed=x.report.groups.ordinary;}
		, x=>{x.report.sites.reviewed.io.pop();}
		, x=>{for(const t of x.report.groups.ordinary)t.semantic.outputs.at(-1).out=t.semantic.outputs.at(-2).out;}
		, x=>{x.report.tools.modules.push("jdk.compiler@22.0.2");}
		, x=>{x.archives.reviewed=x.archives.ordinary;}
		, x=>{x.report.inputs["DeliveryKotlin.kt"]=x.report.inputs["DeliveryJava.java"];}
	]){const c=structuredClone(r);edit(c);c.comparison=sha256(canonicalJson(c.report));assert.throws(()=>jvmDeliveryKeys(c,donor));}
});

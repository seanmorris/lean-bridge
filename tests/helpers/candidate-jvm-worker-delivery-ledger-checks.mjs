import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addJvmDeliveryCells,jvmDeliveryKeys} from "../../scripts/lib/candidate-jvm-worker-delivery-cells.mjs";
const read=s=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+s+".json",import.meta.url)),r=JSON.parse(read("jvm-worker-delivery")),donor=JSON.parse(read("jvm-workers")),ledger=JSON.parse(read("ledger"));
test("only five worker signatures per author and JVM host come from this separate installed-client job",()=>{
	const m=new Map();assert.equal(addJvmDeliveryCells(m,ledger,read),20);assert.equal(new Set([...m.keys()].map(k=>k.split("/")[1])).size,5);
	assert.ok([...m.keys()].every(k=>!k.includes("iterator")&&!k.includes("host-object")&&k.endsWith("/signature")));
	const already=new Map([[jvmDeliveryKeys(r,donor).at(-1),"previous"]]);assert.throws(()=>addJvmDeliveryCells(already,ledger,read));assert.equal(already.size,1);
});
test("a legitimate group cannot be attributed to the other package, language, or compiler-free runtime",()=>{
	for(const edit of [
		x=>{x.report.groups.reviewed=x.report.groups.ordinary;},x=>{x.report.sites.reviewed.io.pop();},
		x=>{for(const t of x.report.groups.ordinary)t.semantic.outputs.at(-1).out=t.semantic.outputs.at(-2).out;},
		x=>{x.report.tools.modules.push("jdk.compiler@22.0.2");},x=>{x.archives.reviewed=x.archives.ordinary;},
		x=>{x.report.inputs["DeliveryKotlin.kt"]=x.report.inputs["DeliveryJava.java"];}
	]){const c=structuredClone(r);edit(c);c.comparison=sha256(canonicalJson(c.report));assert.throws(()=>jvmDeliveryKeys(c,donor));}
});

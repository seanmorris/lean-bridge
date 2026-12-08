/** @file Reject an unobserved callback, wrong artifact, incomplete relocation or repeated Unit credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addJvmUnitCells,unitCallbackContract} from "../../scripts/lib/candidate-jvm-unit.mjs";

const bytes=p=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+p+".json",import.meta.url));
test("Unit callback observations add four JVM cells, not eight deployments or forty invocations",()=>{
	const ledger=JSON.parse(bytes("ledger")),m=new Map();
	assert.equal(addJvmUnitCells(m,ledger,bytes),4);
	assert.deepEqual([...m.keys()],["java/unit/ordinary-source/callback-parameter","kotlin/unit/ordinary-source/callback-parameter","java/unit/reviewed-ir/callback-parameter","kotlin/unit/reviewed-ir/callback-parameter"]);
	assert.throws(()=>addJvmUnitCells(m,ledger,bytes));
	for(const alter of [r=>{r.observation.runs.pop();},r=>{r.routes[0].contract.position="result";},r=>{r.routes[1].archive=r.routes[0].archive;},r=>{r.observation.libc="glibc 2.36";},r=>{r.caller["UnitCaller.java"]=r.caller["UnitCaller.kt"];},r=>{r.observation.runs[0].observed=0;}])
	{
		const r=JSON.parse(bytes("jvm-unit-callback"));alter(r);const raw=canonicalJson(r),map=new Map();
		assert.throws(()=>addJvmUnitCells(map,{...ledger,jvmUnitCallback: {...ledger.jvmUnitCallback,sha256: sha256(raw)}},k=>k==="jvm-unit-callback"?raw:bytes(k)));
		assert.equal(map.size,0);
	}
});
test("Unit in a callback return alone is not a Unit callback argument",()=>{
	const u={kind: "primitive",name: "unit"},cb={kind: "callback",id: "cb",callable: {parameters: [{type: u}],result: {type: u}}};
	const ir={types: [cb],declarations: ["callUnit","twiceUnit"].map(name=>({id: "lean:Callables."+name,name,source: {declaration: "Callables."+name},parameters: [{type: u},{type: {kind: "named",id: "cb"},ownership: "borrow"}],result: {type: u}}))};
	assert.equal(unitCallbackContract(ir).position,"callback-parameter");
	const bad=structuredClone(ir);bad.types[0].callable.parameters[0].type={kind: "primitive",name: "bool"};
	assert.throws(()=>unitCallbackContract(bad));
});

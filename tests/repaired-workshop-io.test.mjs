/** @file A host CALL/task is not itself an IO witness: verify the public effect and its immediate behavior. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {immediateWorkshopIo,ioResult,workshopIoCases} from "../scripts/lib/repaired-workshop-io.mjs";
import {sha256} from "../src/capsule/node.mjs";
import {observe} from "./fixtures/repaired-workshop-io/observe.mjs";
test("only a synchronous IO binding with the expected host member and failure contract qualifies",async()=>{
	const ir=JSON.parse(await readFile(new URL("./fixtures/candidate-npm-consumers/workshop-callbacks.binding-ir.json",import.meta.url)));
	assert.equal(immediateWorkshopIo(ir).resultMode,"value");
	for(const change of [
		d=>{d.resultMode="promise";}
		, d=>{d.source.extensions["lean-lang.org/effect"]="pure";}
		, d=>{d.failure.errors.pop();}
		, d=>{d.source.extensions["lean-bridge.dev/host-member-phases"].call=[];}
	]){
		const changed=structuredClone(ir);change(changed.declarations.find(d=>d.name==="identity"));assert.throws(()=>immediateWorkshopIo(changed));
	}
});
test("a host operation that drops the side effect, wraps the error, or only returns a promise fails the probe",()=>{
	const call=v=>v.identity();assert.deepEqual(observe(call),ioResult);assert.throws(()=>observe(v=>v));
	const wraps=v=>{
		try
		{return call(v);}
		catch
		{throw Error("meter disconnected");}
	};
	assert.throws(()=>observe(wraps));
	assert.throws(()=>observe(v=>Promise.resolve(call(v))));
});
test("only the two author routes and five real installed IO hosts enter the repaired ledger",async()=>{
	const read=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
	const parent=await read("npm-workshop-objects-hosted.json"),raw=await read("workshop-immediate-io.json"),r=JSON.parse(raw);
	assert.equal(sha256(raw),"ab94929a6e8f0bdf38bb768c6af81c13287320413cd2cc56d1e04bc331bc97d6");
	assert.deepEqual(workshopIoCases(parent,r),r.positions);assert.equal(r.positions.length,10);assert.ok(r.positions.every(k=>k.includes("/io/")&&k.endsWith("/signature")));
	for(const change of [
		v=>{v.rows.pop();}
		, v=>{v.rows[0].site.effect="EIO";}
		, v=>{v.rows[2].named.node.resolved.direct["@lean-bridge/runtime"]="1.0.0";}
		, v=>{v.rows[1].named.browsers.react.first.firefox.observations.react.calls=[1,1];}
		, v=>{delete v.rows[3].named.browsers.plain.relocated.webkit;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>workshopIoCases(parent,bad));
	}
});

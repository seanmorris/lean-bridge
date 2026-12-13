/** Historical and repaired projects were both consumed by independent, stock NuGet projects. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrDonor} from "./candidate-clr-worker-delivery.mjs";
import {clrWorkerKeys} from "./candidate-clr-worker-cells.mjs";
import {clrDeliveryKeys} from "./candidate-clr-delivery-cells.mjs";
import {checkClrDeliveryReport} from "./candidate-clr-delivery-observations.mjs";
import {clrDeliveryDigest,deriveClrCursors} from "./candidate-clr-worker-cursors.mjs";
import {checkRepairedClrWorkerBuilds,repairedClrWorkerReceipt} from "./repaired-clr-worker-builds.mjs";
const originalCursor="7a0d4bf093c65d1884b32849218446096ac5285396d98936cd316b6fb5b5fa0d";
const read=(raw,pin)=>{assert.equal(sha256(raw),pin);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;};
export function compareClrWorkerConsumers({oldBuilds,oldDelivery,oldCursor,newBuilds},report,packageHashes,existing){
	const old=read(oldBuilds,clrDonor),delivery=read(oldDelivery,clrDeliveryDigest),cursor=read(oldCursor,originalCursor),builds=read(newBuilds,repairedClrWorkerReceipt);
	checkRepairedClrWorkerBuilds(old,builds.passes);
	const ids=[...clrWorkerKeys(old),...clrDeliveryKeys(delivery,old)],contracts=builds.passes.first.contracts;
	const cursors=Object.fromEntries(Object.entries(contracts).map(([k,c])=>[k,c.cursor]));
	assert.deepEqual(deriveClrCursors(delivery,old,cursors,cursor.inputs),cursor);
	// All three archives, including both different primary author releases, are byte-identical.
	// This makes the earlier deployment's DLL and native member hashes an independent full closure.
	for(const pass of ["first","second"])assert.deepEqual(builds.passes[pass].packs,old.passes[pass].packs);
	const events=checkClrDeliveryReport(report,builds,delivery.closure,packageHashes);
	assert.deepEqual(report.tools,delivery.report.tools);
	for(const route of ["ordinary","reviewed"]){
		assert.deepEqual(contracts[route].delivery,report.site[route]);
		for(const pass of ["first","second"]){
			const a=delivery.report.records[pass][route],b=report.records[pass][route];
			for(const key of ["restored","expectedFiles","files"])assert.deepEqual(b[key],a[key],pass+"/"+route+" "+key);
		}
		ids.push("dotnet/async-iterator/"+(route==="ordinary"?"ordinary-source":"reviewed-ir")+"/signature");
	}
	assert.equal(new Set(ids).size,20);
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);
	return {ids,events};
}

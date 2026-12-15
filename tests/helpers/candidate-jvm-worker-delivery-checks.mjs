/** @file Require original and supplemental JVM applications on the installed packages. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {checkWorkerDeliveryTrial,installedWorkerClasspath,programs} from "../../scripts/lib/candidate-jvm-worker-delivery.mjs";
const donor=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/jvm-workers.json",import.meta.url)));
test("a source-free JVM pass must run both original and both supplemental applications before and after its second move",()=>{
	const outputs=[];for(const mode of ["installed","relocated"])for(const [main,s] of Object.entries(programs))for(const order of s.source==="candidate"?["ordinary-first","peer-first"]:["ordinary-first"])outputs.push({mode,main,order,out: s.message});
	const t={pass: "first",semantic: {...installedWorkerClasspath(donor.packs,"ordinary"),compiled: Object.fromEntries(Object.keys(programs).map(k=>[k+".class","a".repeat(64)])),outputs}};
	assert.match(checkWorkerDeliveryTrial(t,"first",donor.packs,"ordinary"),/^[0-9a-f]{64}$/u);
	for(const change of [x=>{x.semantic.outputs.pop();},x=>{x.semantic.outputs.at(-1).main="DeliveryJava";},x=>{x.semantic.poms={};},x=>{x.semantic.compiled["DeliveryKotlin.kt"]="f".repeat(64);},x=>{x.semantic.closure=installedWorkerClasspath(donor.packs,"reviewed").closure;}])
{
		const v=structuredClone(t);change(v);assert.throws(()=>checkWorkerDeliveryTrial(v,"first",donor.packs,"ordinary"));
}
});

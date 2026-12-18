/** @file Verify four JVM field positions through both installed callers. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addJvmHostFieldCells,jvmHostFieldKeys} from "../../scripts/lib/candidate-jvm-host-field-cells.mjs";
import {installedRepairedJvmHostFields,repairedJvmHostFieldKeys} from "../../scripts/lib/repaired-jvm-host-field-keys.mjs";
import {installedNestedWordFields,nestedWordKeys} from "../../scripts/lib/stock-nested-maven-word.mjs";
import {installedStockJvmRecursiveFields,stockJvmRecursiveFieldKeys} from "../../scripts/lib/stock-jvm-recursive-field-keys.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),base=JSON.parse(read("jvm-host-fields"));
test("resolve and run both original JVM clients on each route before crediting exactly four field positions",()=>{
	const cells=new Map();assert.equal(addJvmHostFieldCells(cells,ledger,read),4);
	assert.deepEqual([...cells.keys()],["java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/host-object/"+r+"/field")));
	const clash=new Map([[...cells.entries()].at(-1)]);assert.throws(()=>addJvmHostFieldCells(clash,ledger,read));assert.equal(clash.size,1);
});
test("recursive fields require both fresh JVM installs, four independent builds and an actual move",()=>{
	const control=read("jvm-recursive-field"),raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/maven-recursive-field-installs.json",import.meta.url));
	const ids=installedStockJvmRecursiveFields(control,raw,new Set());
	assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(route=>["java","kotlin"].map(h=>h+"/recursive/"+route+"/field")));
	assert.throws(()=>installedStockJvmRecursiveFields(control,raw,new Set([ids.at(-1)])),/already counted/u);
	for(const edit of [
		r=>{r.stock["ordinary-source"].java.results.pop();}
		, r=>{delete r.stock["reviewed-ir"].kotlin;}
		, r=>{r.captures["reviewed-ir"].second.author=r.captures["ordinary-source"].first.author;}
		, r=>{r.stock["ordinary-source"].java.location="relocated/package.jar";}]){
		const r=JSON.parse(raw);edit(r.result);r.replay.receipt=sha256(canonicalJson(r.result));assert.throws(()=>stockJvmRecursiveFieldKeys(JSON.parse(control),r,new Set()));
		}
});
test("the nested Maven Subtype field requires a field-specific refusal separate from the enclosing record",async()=>{
	const bytes=n=>readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/"+n+".json",import.meta.url));
	const b=bytes("nested-maven-stock-installs"),raw=bytes("maven-subtype-fields"),parent=JSON.parse(b),ids=await installedNestedWordFields(b,raw,new Set());
	assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(route=>["java","kotlin"].map(p=>p+"/subtype/"+route+"/field")));
	await assert.rejects(installedNestedWordFields(b,raw,new Set([ids.at(-1)])),/already counted/u);
	for(const edit of [
		r=>{r.routes[0].site.constructor=r.routes[0].site.enclosing;}
		, r=>{r.routes[1].clients.kotlin.relocated=r.routes[0].clients.kotlin.installed;}

		, r=>{delete r.routes[0].clients.java;}
		, r=>{r.routes[0].clients.kotlin.resolution.installedPom="0".repeat(64);}]){
		const r=JSON.parse(raw);edit(r);await assert.rejects(nestedWordKeys(parent,r,new Set()));
		}
});
test("the repaired Maven ledger requires the pinned component, both typed clients and two independent deployments",()=>{
	const bytes=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/maven-host-field-installs.json",import.meta.url));
	const ids=installedRepairedJvmHostFields(read("jvm-host-fields"),bytes,new Set());assert.deepEqual(ids,jvmHostFieldKeys(base));
	assert.throws(()=>installedRepairedJvmHostFields(read("jvm-host-fields"),bytes,new Set([ids[3]])),/already counted/u);
	for(const edit of [r=>{r.stock.reviewed.resolution.installedPom=r.stock.reviewed.resolution.closure[r.stock.reviewed.resolution.paths[0]];}
		, r=>{delete r.stock.ordinary.rejections["WrongMeter.kt"];}
		, r=>{r.stock.reviewed.stages.relocated.InstalledKt=r.stock.reviewed.stages.relocated.Installed;}
		, r=>{r.trials[1].captures.ordinary.author=r.trials[0].captures.ordinary.author;}]){
		const r=JSON.parse(bytes);edit(r);const {schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;
		r.comparison=sha256(canonicalJson({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
		assert.throws(()=>repairedJvmHostFieldKeys(base,r,new Set()));
		}
});
test("a copied JAR, missing Kotlin rejection, or changed return identity fails even after rehashing trial reports",()=>{
	for(const mutate of [i=>{i.resolvedPom="9".repeat(64);},i=>{i.rejections.pop();},i=>{i.observations.InstalledKt=i.observations.Installed;},i=>{i.secondMove=false;}])
{
		const r=structuredClone(base);
		for(const t of r.trials)
{const i=r.installs[t.pass].reviewed;mutate(i);t.results.reviewed.install=sha256(canonicalJson(i));}
		const {schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;r.comparison=sha256(canonicalJson({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
		assert.throws(()=>jvmHostFieldKeys(r));
}
});

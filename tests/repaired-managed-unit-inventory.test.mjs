/** @file Check managed unit callback positions against installed evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {installedManagedUnitPositions,repairedUnitPositions} from "../scripts/lib/repaired-managed-unit-inventory.mjs";
const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
test("only six managed Unit callback parameter cells qualify, none twice",async()=>{
	const ids=await installedManagedUnitPositions(bytes,new Set());assert.equal(new Set(ids).size,6);
	assert.ok(ids.every(id=>id.endsWith("/callback-parameter")));
	await assert.rejects(installedManagedUnitPositions(bytes,new Set([ids[0]])),/already credited/u);
});
for(const group of ["jvm","nuget"])test(group+" requires the repaired archive, stock resolution and unchanged public callback behavior",async()=>{
	const p=group+"-corpus-hosted.json",f=group+"-unit-restore.json",base="../successor-c601940/";
	const old=await bytes(base+p),control=await bytes(base+f),current=await bytes(p),r=JSON.parse(await bytes(f)),jvm=group==="jvm";
	const check=x=>repairedUnitPositions(group,old,control,current,x,new Set());
	assert.equal(check(r).length,jvm?4:2);assert.throws(()=>check(JSON.parse(control)));
	for(const edit of [
		x=>x.upload++,x=>x.routes.reverse(),x=>x.routes[0].archive=x.routes[1].archive
		, x=>{if(jvm)x.routes[1].resolved.paths.pop();else x.routes[1].resolution.direct=[];}
		, x=>{if(jvm)x.observation.runs.pop();else x.routes[1].observation.runs[1].sameException=false;}
		, x=>{if(jvm)x.routes[0].classes.kotlin=x.routes[0].classes.java;else x.routes[0].compiled=x.routes[0].assembly;}]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>check(bad));
		}
});

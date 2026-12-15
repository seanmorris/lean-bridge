/** @file Validate installed nested-record evidence from Maven. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockNestedMavenRoutes,nestedMavenStockControl,nestedMavenStockInstalls,qualifyStockNestedMaven} from "../scripts/lib/stock-nested-maven-evidence.mjs";

test("nested-record Maven controls bind both actual clients, resolved closure and moved calls to each archive",async()=>{
	const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/nested-maven-stock-controls.json",import.meta.url)),v=JSON.parse(b);
	assert.equal(sha256(b),nestedMavenStockControl);assert.equal(b.toString(),canonicalJson(v));
	assert.deepEqual(await checkStockNestedMavenRoutes(v.routes,false),v.sites);
	assert.equal(v.sites.filter(k=>!k.includes("/fin/")).length,16);
	for(const edit of [
		r=>r.pop()
		, r=>r[1].hosted.upload=r[0].hosted.upload
		, r=>r[0].clients.kotlin.source=r[0].clients.java.source
		, r=>r[1].clients.java.resolution.direct.push("manual-runtime")
		, r=>r[0].clients.java.relocated=""
		, r=>r[1].checked.callers.java.positions.push("checked-record/field")
	]){const wrong=structuredClone(v.routes);edit(wrong);await assert.rejects(checkStockNestedMavenRoutes(wrong,false));}
});

test("repaired nested Maven installs qualify 16 new positions and leave four previously verified Fin fields alone",async()=>{
	const read=async(name,pin)=>{const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/nested-maven-stock-"+name+".json",import.meta.url));assert.equal(sha256(b),pin);return JSON.parse(b);};
	const c=await read("controls",nestedMavenStockControl),r=await read("installs",nestedMavenStockInstalls),occupied=new Set(c.sites.filter(k=>k.includes("/fin/")));
	const added=await qualifyStockNestedMaven(c,r,occupied);assert.equal(new Set(added).size,16);
	for(const edit of [
		v=>v[2].hosted.upload=v[0].hosted.upload
		, v=>v[3].captures[0].cache.policy="use"
		, v=>v[0].captures[1].output=v[0].captures[0].output
		, v=>v[1].clients.kotlin.resolution.direct.push("runtime")
		, v=>v[3].checked.callers.java.positions.push("checked-record/parameter")]){
		const bad=structuredClone(r.routes);edit(bad);await assert.rejects(checkStockNestedMavenRoutes(bad,true,c.routes));
		}
	occupied.add(added[0]);await assert.rejects(qualifyStockNestedMaven(c,r,occupied));
});

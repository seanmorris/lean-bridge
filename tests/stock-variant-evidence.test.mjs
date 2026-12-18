/** @file Validate variant evidence from stock package installations. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalVariantBuilds} from "../scripts/lib/repaired-variant-builds.mjs";
import {checkStockVariantInstalls,installedStockVariantFields,qualifyVariantReleases} from "../scripts/lib/stock-variant-evidence.mjs";
test("stock variant clients require all six named SDKs, both linker interfaces and all relocated providers",async()=>{
	const old=await originalVariantBuilds(),raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-variant-stock-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"c7014f28f6957db8ebca7d6e05610fc53c38128eddd51c11d1d5922361bf01e5");const control=JSON.parse(raw);
	assert.deepEqual(checkStockVariantInstalls(old,old,control),old.positions);
	for(const edit of [
		v=>v.records.splice(2,1)
		, v=>v.records[0].archive=v.records[1].archive
		, v=>v.records[3].runs[1].rejected=0

		, v=>delete v.records[2].deployment.stages.moved["variant-config"].providers["libgmp.so.10"]
		, v=>v.records[4].deployment.stages.reoccupied=v.records[4].deployment.stages.installed
		, v=>v.records[5].runs[0].loadedLibraries.pop()
		, v=>v.records[1].deployment.binaries["variant-pkg"]=v.records[1].deployment.binaries["variant-config"]]){
		const bad=structuredClone(control);edit(bad);assert.throws(()=>checkStockVariantInstalls(old,old,bad));
		}
});
test("repaired variant field credit excludes the sibling list field and rejects reused evidence",async()=>{
	const base=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url),bytes=f=>readFile(new URL(f,base)),read=async f=>JSON.parse(await bytes("native-variant-stock-"+f+".json"));
	const old=await originalVariantBuilds(),control=await read("install-control"),p=await read("producer"),r=await read("installs"),ids=await installedStockVariantFields(bytes,new Set());
	assert.deepEqual(ids,old.positions);assert.equal(ids.length,4);assert.ok(ids.every(id=>id.includes("/variant/")&&id.endsWith("/field")));
	const check=(prod,install,prior=new Set())=>qualifyVariantReleases(old,control,prod,install,prior);
	assert.throws(()=>check(p,r,new Set([ids[1]])),/already credited/u);
	assert.throws(()=>check(old,control));assert.throws(()=>check(p,control));const bad=structuredClone(p);bad.hosted.upload++;assert.throws(()=>check(bad,r));
	const wrong=structuredClone(r);wrong.records[1].manifest=wrong.records[0].manifest;assert.throws(()=>check(p,wrong));
});

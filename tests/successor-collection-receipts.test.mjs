/** @file Require both installed routes and the original archive for each collection field. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {collectionReceiptPins,successorCollectionPositions} from "../scripts/lib/successor-collection-receipts.mjs";

for(const host of Object.keys(collectionReceiptPins))test(host+": two routes verify 42 installed field positions, not parameter or compiler-only cases",async()=>{
	const path="docs/evidence/successor-c601940/"+host+"-collections-hosted.json";
	const bytes=await readFile(new URL("../"+path,import.meta.url)).catch(e=>{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path]);});
	const r=JSON.parse(bytes),ids=successorCollectionPositions(host,r);
	assert.equal(new Set(ids).size,42);assert.ok(ids.every(id=>id.endsWith("/field")));
	for(const route of ["ordinary-source","reviewed-ir"])for(const shape of ["unit","isize","array","record"])assert.ok(ids.includes(host+"/"+shape+"/"+route+"/field"));
	for(const change of [
		v=>{v.hosted.job++;}
		, v=>{v.hosted.upload++;}
		, v=>{v.product=v.verifier;}
		, v=>{v.routes.reverse();}
		, v=>{v.routes[0].archive.sha256=v.routes[1].archive.sha256;}
		, v=>{v.routes[0].fields.pop();}
		, v=>{v.routes[1].host=host==="rust"?"dotnet":"rust";}
		, v=>{v.routes[0].inner=v.routes[1].inner;}
		, v=>{v.routes[0].calls[0].rejected=0;}
		, v=>{v.routes[1].calls=[];}
		, v=>{delete v.originals.second.tap;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>successorCollectionPositions(host,bad));
	}
});

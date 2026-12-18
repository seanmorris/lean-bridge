/** @file Each repaired recursive result must survive both clean installs in the required hosts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {repairedRecursiveReceiptPositions} from "../scripts/lib/repaired-portable-recursive-receipt.mjs";
import {sha256} from "../src/capsule/node.mjs";

test("24 recursive positions require all eight local installs, not an inferred field",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/portable-recursive.json",import.meta.url));
	assert.equal(sha256(raw),"2b7a4195565515438801bf9a1e28f10f8482159bec8c99e843df13a3a1b9dac0");
	const r=JSON.parse(raw),ids=repairedRecursiveReceiptPositions(r);
	assert.equal(ids.length,24);assert.ok(ids.every(k=>k.split("/")[1]==="recursive"&&!k.endsWith("/field")));
	for(const mutate of [
		v=>v.routes[1].local.python.pop()
		, v=>{v.routes[0].local.ruby.resolution.requested=[];}
		, v=>{v.routes[0].local.rust.observations.pop();}
		, v=>{v.routes[0].local.python=v.routes[1].local.python;}
		, v=>{v.hosted.uploads.reviewed=v.hosted.uploads.ordinary;}
	]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>repairedRecursiveReceiptPositions(bad));
	}
});

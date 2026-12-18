/** @file Only named installs of the exact four full/restricted nested APIs can close these positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compareRepairedNestedDeliveries,verifiedRepairedNestedCases} from "../scripts/lib/repaired-portable-nested-observations.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url)),old=read("candidate-226b7fe8/portable-nested-records.json"),raw=read("package-repair-f3376a0/portable-nested.json");
test("four independent repaired deployments restore 12 archives and 30 distinct sites",()=>{
	const r=JSON.parse(raw),ids=verifiedRepairedNestedCases(old,raw);
	assert.equal(ids.length,30);assert.equal(new Set(ids).size,30);assert.equal(r.deliveries.length,12);
	assert.equal(r.routes.flatMap(x=>Object.values(x.local).flat()).length,16);assert.ok(r.deliveries.every(d=>d.changed.length===0));
	assert.throws(()=>verifiedRepairedNestedCases(raw,old));assert.throws(()=>verifiedRepairedNestedCases(old,old));
	for(const change of [
		s=>{s.hosted.job++;}
		, s=>{s.qualified.pop();}
		, s=>{s.routes[2].contract.positions.push("fin/field");}
		, s=>{s.routes[3].local.python.pop();}
		, s=>{s.routes[3].local.rust[0].probes.code=0;}
		, s=>{s.routes[0].local.ruby[0].resolution.requested.push("ffi");}
		, s=>{s.routes[1].local.python[0].observations.pop();}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>compareRepairedNestedDeliveries(old,bad));
	}
});

/** @file A genuine earlier npm callback install is not evidence of the repaired product. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkedNpmLane} from "../scripts/lib/successor-npm-checked-origin.mjs";
import {namedCallbackPositions} from "../scripts/lib/successor-npm-checked-positions.mjs";
import {compareCheckedDeliveries} from "../scripts/lib/repaired-npm-checked-deliveries.mjs";
const source=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
for(const suite of ["callback-subtype","callback-checked-record"])test(suite+" requires the repaired run, shared runtime and authenticated earlier receipt",()=>{
	const old=source("successor-c601940/npm-"+suite+"-hosted.json"),r=JSON.parse(old),p=source("package-repair-f3376a0/npm-original-corpus.json");
	const lane=checkedNpmLane(suite,48974004370,150631091536,true);
	assert.ok(namedCallbackPositions(r).length>0);assert.throws(()=>namedCallbackPositions(r,true));
	assert.throws(()=>checkedNpmLane(suite,r.hosted.run,r.hosted.job,true));assert.throws(()=>compareCheckedDeliveries(r,old,p));
	assert.notEqual(lane.verifier,r.verifier);assert.throws(()=>compareCheckedDeliveries(r,p,old));
});

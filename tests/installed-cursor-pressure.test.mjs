/** @file Historical controls exercise all four real archives but cannot be promoted to a repaired cursor receipt. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkInstalledCursorPressure,compareCursorPressure,pressureSources} from "../scripts/lib/installed-cursor-pressure.mjs";
import {cursorPressureFiles} from "../scripts/lib/candidate-npm-gap-clients.mjs";
import {repairedCursorPositions} from "../scripts/lib/repaired-cursor-inventory.mjs";
import {sha256} from "../src/capsule/node.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const old=read("docs/evidence/candidate-226b7fe8/npm-workshop-cursor.json");
test("only the fresh exact cursor upload and complete independent executions qualify ten signatures",()=>{
	const r=JSON.parse(read("docs/evidence/package-repair-f3376a0/async-cursor.json")),check=v=>repairedCursorPositions(old,v,new Set());
	const ids=check(r);assert.equal(ids.length,10);assert.throws(()=>repairedCursorPositions(old,r,new Set([ids[1]])));
	for(const change of [
		v=>{v.provenance.upload++;}
		, v=>{v.independent.rows.pop();}
		, v=>{v.independent.rows[0].browser.relocated.webkit.observations.worker.writes[0]=2;}
		, v=>{v.hosted.rows[0].node.after.typed.reason="closed";}
		, v=>{v.independent=JSON.parse(read("docs/evidence/package-repair-f3376a0/async-cursor-install-controls.json"));}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
	}
});
test("each pressure test source in the verifier matches the installed caller",()=>{
	for(const [name,file] of Object.entries(cursorPressureFiles))assert.equal(sha256(read(file)),pressureSources[name]);
});
test("both author inputs and all four installed builds exhibit refusal, cancellation, recovery and exactly-once cleanup",()=>{
	const r=JSON.parse(read("docs/evidence/package-repair-f3376a0/async-cursor-install-controls.json"));
	checkInstalledCursorPressure(old,r,true);assert.throws(()=>checkInstalledCursorPressure(old,r,false));
	const replay=structuredClone(r);replay.rows[0].browser.engines.webkit.version="99.1";compareCursorPressure(r,replay);
	delete replay.rows[0].browser.relocated.webkit;assert.throws(()=>compareCursorPressure(r,replay));
	for(const mutate of [
		x=>{x.original.upload++;}
		, x=>{x.rows.pop();}
		, x=>{x.builds.rows.reverse();}
		, x=>{for(const v of x.rows)v.node.resolved.direct["@lean-bridge/runtime"]="1.0.0";}
		, x=>{for(const v of x.rows)for(const e of [v.node.before.typed,v.node.after.typed])e.reason="closed";}
		, x=>{for(const v of x.rows)for(const d of ["engines","relocated"])v.browser[d].firefox.observations.worker.writes[0]=2;}
		, x=>{delete x.rows[1].browser.relocated.webkit;}
		, x=>{x.rows[3].receipt=x.rows[0].receipt;}
	]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>checkInstalledCursorPressure(old,bad,true));
	}
});

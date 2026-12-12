/** @file Historical controls exercise all four real archives but cannot be promoted to a repaired cursor receipt. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkInstalledCursorPressure,compareCursorPressure,pressureSources} from "../scripts/lib/installed-cursor-pressure.mjs";
import {cursorPressureFiles} from "../scripts/lib/candidate-npm-gap-clients.mjs";
import {sha256} from "../src/capsule/node.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const old=read("docs/evidence/candidate-226b7fe8/npm-workshop-cursor.json");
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

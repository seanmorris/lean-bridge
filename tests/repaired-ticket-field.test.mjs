/** @file The nominal field requires installed field-specific error/recovery observations on every host. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {installedTicketFieldPositions} from "../scripts/lib/repaired-ticket-field.mjs";
test("the Ticket field rehearsal proves its caller works but never qualifies the repaired product",()=>{
	const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url)),old=read("successor-c601940/npm-ticket-exchange-hosted.json"),program=read("candidate-226b7fe8/npm-ticket-field.json"),raw=read("package-repair-f3376a0/npm-ticket-field-install-controls.json");
	assert.equal(sha256(raw),"d1bea2a2703337feb180100290c36237b8220e4051d0f4dcba8c2fa54a04cc38");const r=JSON.parse(raw);
	const check=v=>installedTicketFieldPositions(old,old,program,v,true);
	assert.deepEqual(check(r),r.positions);assert.deepEqual(r.positions,[]);assert.throws(()=>installedTicketFieldPositions(old,old,program,r,false));
	for(const change of [
		x=>{x.rows[0].contract.field="peers";}
		, x=>{x.rows[0].named.typed.rejected.pop();}
		, x=>{x.rows[1].browsers.plain.relocated.webkit.observations.worker.after=1;}
		, x=>{x.rows[1].browsers.react.first.firefox.observations.react.recovery="0";}
		, x=>{x.rows.reverse();}
		, x=>{x.hosted.upload++;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
	}
});

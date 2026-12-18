/** @file An unrelated component, missing cancellation or different consumer cannot stand in for a WIT install. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkWitInstalls,repairedWitObjectPositions} from "../scripts/lib/repaired-wit-object-installs.mjs";
const source=await readFile(new URL("../docs/evidence/successor-c601940/wit-objects-hosted.json",import.meta.url));
const previous=JSON.parse(source);
test("the repaired upload supplies 22 distinct sites and cannot credit an overlap, stale upload or reused root",async ()=>{
	const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/wit-objects.json",import.meta.url));
	const positions=await repairedWitObjectPositions(source,b,new Set());assert.equal(positions.length,22);
	await assert.rejects(repairedWitObjectPositions(source,b,new Set([positions[0]])));
	for(const edit of [r=>{r.hosted.id=previous.hosted.id;},r=>{r.suites.meters.captures[0].peer.author=r.suites.exchange.captures[0].ordinary.author;}])
	{
		const r=JSON.parse(b);edit(r);await assert.rejects(repairedWitObjectPositions(source,canonicalJson(r),new Set()));
	}
});
test("both original WIT object applications reproduce their full installed behavior",async ()=>{
	for(const name of ["exchange","meters"])assert.deepEqual(await checkWitInstalls(name,previous.suites[name],"--successor"),previous.suites[name].positions);
	await assert.rejects(repairedWitObjectPositions(source,source,new Set()));
});
test("reject a substituted archive, guest, independent install or cancellation observation",async ()=>{
	for(const [name,edit] of [
		["meters",s=>{s.archives.peer=s.archives.ordinary;}]
		, ["meters",s=>{s.client.guests.peers=s.client.guests.solo;}]
		, ["exchange",s=>{delete s.client.effects.reviewed.delivery.cancel;}]
		, ["exchange",s=>{s.independent=s.archives.ordinary.inner;}]
	]){
		const s=structuredClone(previous.suites[name]);edit(s);
		if(s.independent===previous.suites[name].independent)s.independent=sha256(canonicalJson(s.client));
		await assert.rejects(checkWitInstalls(name,s,"--successor"));
	}
});

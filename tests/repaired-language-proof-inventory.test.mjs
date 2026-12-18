/** @file Check the installed proof-argument inventory by language. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {languageProofPositions,languageProofReceipts,installedLanguageProof} from "../scripts/lib/repaired-language-proof-inventory.mjs";
const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
for(const profile of Object.keys(languageProofReceipts))test(profile+" proof cases need both independent installations; no fields or results",async()=>{
	const file="language-proof-"+profile+".json",r=JSON.parse(await bytes(file)),pair=r.releases;
	const check=(v,occupied=[])=>languageProofPositions(profile,v,new Set(occupied)),ids=check(pair);
	assert.deepEqual(ids,r.positions);assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","signature"].map(site=>[profile,"proof",route,site].join("/"))));
	assert.throws(()=>check(pair,[ids[0]]));
	const client=v=>v.repaired.application.installs[1].applications[0];
	for(const change of [
		v=>v.repaired=v.earlier
		, v=>v.repaired.producer.hosted.job++
		, v=>v.repaired.application.installs.reverse()
		, v=>v.earlier.producer.rows[1].builds[1].output=v.earlier.producer.rows[0].builds[0].output
		, v=>{client(v).archive="0".repeat(64);}
		, v=>{client(v).resolution.requested=["wrong"];}
		, v=>{const c=client(v);if(profile==="rust")c.rejected.message="package missing";else c.stages[1].rejected.diagnostic="package missing";}
		, v=>{const c=client(v);if(profile==="rust")c.source="0".repeat(64);else c.caller="0".repeat(64);}
		, v=>{const c=client(v);if(profile==="rust")c.observations.pop();else c.stages.pop();}
		, v=>v.repaired.application.installs[0].applications.pop()
	]){const bad=structuredClone(pair);change(bad);assert.throws(()=>check(bad));}
	await assert.rejects(installedLanguageProof(n=>n===file?Buffer.from(JSON.stringify({...r,positions: [...ids,profile+"/proof/ordinary-source/field"]})):bytes(n),new Set()));
});

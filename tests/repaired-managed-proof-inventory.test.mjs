/** @file Check which managed proof arguments have installed witnesses. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {managedProofPositions,managedProofReceipts,installedManagedProof} from "../scripts/lib/repaired-managed-proof-inventory.mjs";
const bytes=path=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+path,import.meta.url));
for(const group of Object.keys(managedProofReceipts))test(group+" proof parameters and signatures require both stock installations",async()=>{
	const record=JSON.parse(await bytes("managed-proof-"+group+".json")),pair=record.releases;
	const ids=managedProofPositions(group,pair,new Set()),p=group==="dotnet"?"dotnet":"java";
	assert.deepEqual(ids,record.positions);assert.equal(ids.length,group==="dotnet"?4:8);assert.ok(ids.every(k=>!k.endsWith("/field")));
	assert.throws(()=>managedProofPositions(group,pair,new Set([ids[0]])));
	for(const change of [
		r=>{r.repaired=r.earlier;},r=>r.repaired.producer.hosted.upload++
		, r=>{const builds=r.repaired.producer.rows[0].builds;builds[1].author=builds[0].author;}
		, r=>r.repaired.application.installs[0].archives[0].bytes++
		, r=>{r.repaired.application.installs[0].clients[p].negative.diagnostic="dependency not found";}
		, r=>{r.repaired.application.installs[1].clients[p].relocated="";}
		, r=>{const c=r.repaired.application.installs[0].clients[p];if(group==="dotnet")c.resolved.compile="wrong.dll";else c.resolution.paths.push("wrong.jar");}
		, r=>{if(group==="dotnet")r.repaired.assemblyStamps[0].normalized.receipt="0".repeat(64);else delete r.repaired.application.installs[0].clients.kotlin;}
	]){const bad=structuredClone(pair);change(bad);assert.throws(()=>managedProofPositions(group,bad,new Set()));}
	await assert.rejects(installedManagedProof(async file=>{
		if(file!=="managed-proof-"+group+".json")return bytes(file);
		return Buffer.from(JSON.stringify({...record,positions: [...ids,p+"/proof/ordinary-source/field"]}));
	},new Set()));
});

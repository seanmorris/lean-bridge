/** @file Historical and repaired projects were both consumed by independent, stock NuGet projects. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrDonor} from "./candidate-clr-worker-delivery.mjs";
import {clrWorkerKeys} from "./candidate-clr-worker-cells.mjs";
import {clrDeliveryKeys} from "./candidate-clr-delivery-cells.mjs";
import {checkClrDeliveryReport} from "./candidate-clr-delivery-observations.mjs";
import {clrDeliveryDigest,deriveClrCursors} from "./candidate-clr-worker-cursors.mjs";
import {checkRepairedClrWorkerBuilds,repairedClrWorkerReceipt} from "./repaired-clr-worker-builds.mjs";
const originalCursor="7a0d4bf093c65d1884b32849218446096ac5285396d98936cd316b6fb5b5fa0d";
const read=(raw,pin)=>{assert.equal(sha256(raw),pin);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;};
/**
 * Check worker restores, cursor behavior and deployed file hashes across both NuGet releases.
 *
 * @param records - Original and repaired producer receipts, including delivery and cursor controls.
 * @param records.oldBuilds - Original worker package builds.
 * @param records.oldDelivery - Original application delivery evidence.
 * @param records.oldCursor - Original asynchronous cursor evidence.
 * @param records.newBuilds - Repaired worker package builds.
 * @param report - Independent consumer deployment report.
 * @param packageHashes - Expected archive hashes by author route and peer.
 * @param existing - Positions already credited by other release receipts.
 */
export function compareClrWorkerConsumers({oldBuilds,oldDelivery,oldCursor,newBuilds},report,packageHashes,existing)
{
	const old=read(oldBuilds,clrDonor),delivery=read(oldDelivery,clrDeliveryDigest),cursor=read(oldCursor,originalCursor),builds=read(newBuilds,repairedClrWorkerReceipt);
	checkRepairedClrWorkerBuilds(old,builds.passes);
	const ids=[...clrWorkerKeys(old),...clrDeliveryKeys(delivery,old)],contracts=builds.passes.first.contracts;
	const cursors=Object.fromEntries(Object.entries(contracts).map(([k,c])=>[k,c.cursor]));
	assert.deepEqual(deriveClrCursors(delivery,old,cursors,cursor.inputs),cursor);
	// All three archives, including both different primary author releases, are byte-identical.
	// This makes the earlier deployment's DLL and native member hashes an independent full closure.
	for(const pass of ["first","second"])assert.deepEqual(builds.passes[pass].packs,old.passes[pass].packs);
	const events=checkClrDeliveryReport(report,builds,delivery.closure,packageHashes);
	assert.deepEqual(report.tools,delivery.report.tools);
	for(const route of ["ordinary","reviewed"])
	{
		assert.deepEqual(contracts[route].delivery,report.site[route]);
		for(const pass of ["first","second"])
		{
			const a=delivery.report.records[pass][route],b=report.records[pass][route];
			for(const key of ["restored","expectedFiles","files"])assert.deepEqual(b[key],a[key],pass+"/"+route+" "+key);
		}
		ids.push("dotnet/async-iterator/"+(route==="ordinary"?"ordinary-source":"reviewed-ir")+"/signature");
	}
	assert.equal(new Set(ids).size,20);
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);
	return {ids,events};
}

/**
 * Recompute the positions from the two producers and the separately hosted stock application.
 *
 * @param bytes - Encoded delivery receipt for the independent NuGet client.
 * @param records - Original and repaired producer receipts, including delivery and cursor controls.
 * @param existing - Positions already credited by other release receipts.
 */
export function verifyClrWorkerDelivery(bytes,records,existing)
{
	const r=read(bytes,"83e57ef1a2fa3f3db8d30bcb93fa652ff241ed2258911bc9707115c6cdb7c82e");
	assert.deepEqual(Object.keys(r).sort(),["comparison","hosted","log","packageHashes","positions","producer","report","scope"]);
	assert.deepEqual([r.scope,r.producer,r.comparison],["independent-repaired-clr-delivery",repairedClrWorkerReceipt,sha256(canonicalJson(r.report))]);
	assert.deepEqual(r.hosted,{run: 49070639601,job: 150943156096,attempt: 1,upload: 16658241457,bytes: 3044,digest: "sha256:ee521f8f8b73f3fe712dbaefb9f381881f8c960dba10f196ece63a80306bf8c1"});assert.equal(r.log,"547d3403d77b9f890fb63ab65b0ce21e1d6536a0f8446cedb81ac5e5de065ade");
	assert.deepEqual(Object.keys(r.packageHashes).sort(),["ordinary","peer","reviewed"]);
	const verified=compareClrWorkerConsumers(records,r.report,r.packageHashes,existing);assert.deepEqual(r.positions,verified.ids);return verified.ids;
}
/**
 * Load both NuGet producer revisions and verify their installed worker and cursor clients.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedClrWorkerPositions(bytes,existing)
{
	return verifyClrWorkerDelivery(await bytes("clr-worker-delivery.json"),{
		oldBuilds: await bytes("../candidate-226b7fe8/clr-workers.json")
		, oldDelivery: await bytes("../candidate-226b7fe8/clr-worker-delivery.json")
		, oldCursor: await bytes("../candidate-226b7fe8/clr-async-iterator.json")
		, newBuilds: await bytes("clr-worker-builds.json")
	},existing);
}

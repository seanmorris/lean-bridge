/** @file Bind the Tariff field callers to their own runs, even though they use the application-function SDKs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {verifiedTariffPositions} from "./successor-tariff-upload.mjs";
import {tariffFieldPositions,tariffOrigin} from "./successor-tariff-fields.mjs";
import {checkNativeFunctionInstalls} from "./repaired-native-function-installs.mjs";
import {verifiedNativeFunctionPositions} from "./successor-native-functions-upload.mjs";
import {checkRepairedNativeFunctionsOrigin} from "./repaired-native-function-inventory.mjs";
/**
 * Compare twelve third-party builds to the original job on the identical SDKs. Local compiler binary
 * hashes may differ; both executions must individually prove the binaries survived relocation.
 *
 * @param previous - Earlier authenticated field job.
 * @param controls - Local reinstallations of the earlier native SDKs using the separate field clients.
 */
export async function tariffControls(previous,controls)
{
	assert.equal(sha256(previous),"b2385fe548c1d56c4020c8dcc420e08ded63d5919fab2958bddfcc6e8554434b");
	assert.equal(sha256(controls),"f916b2770a398656d447f0ae40fd305ee00ad700beebacfc44ef74cb5b4db89d");
	const old=JSON.parse(previous),c=JSON.parse(controls),parent=await tariffOrigin(),ids=await verifiedTariffPositions(old);
	assert.equal(c.scope,"historical-stock-native-tariff-fields");assert.deepEqual(await tariffFieldPositions(c.data,parent),ids);
	assert.deepEqual(c.positions,ids);assert.ok(ids.every(k=>!parent.positions.includes(k)));
	for(const [i,t] of c.data.trials.entries())
	{
		const before=old.data.trials[i],{binaries,...run}=t.trial,{binaries: earlier,...reference}=before.trial;
		assert.deepEqual(Object.keys(binaries),Object.keys(earlier));assert.deepEqual({...t,trial: run},{...before,trial: reference});
	}
	return c;
}
/**
 * Validate all five Tariff field placements, the separate parent native application receipts,
 * and the unchanged public callers before crediting this repaired product.
 *
 * @param previous - Authenticated original field runs.
 * @param controls - Historical named SDK install controls.
 * @param parentBytes - Repaired SDK upload and actual third-party installations, pinned by the ledger.
 * @param r - Independently compiled field applications on those repaired SDKs.
 * @param existing - Already credited repaired positions.
 */
export async function repairedTariffFieldPositions(previous,controls,parentBytes,r,existing)
{
	const c=await tariffControls(previous,controls),parent=JSON.parse(parentBytes);
	checkRepairedNativeFunctionsOrigin(parent.hosted);
	const functions=verifiedNativeFunctionPositions(parent,true);checkNativeFunctionInstalls(parent,parent.independent);
	assert.equal(r.scope,"repaired-stock-native-tariff-fields");
	const ids=await tariffFieldPositions(r.data,parent,sha256(parentBytes));
	assert.deepEqual(ids,r.positions);assert.deepEqual(ids,c.positions);assert.ok(ids.every(k=>!functions.includes(k)&&!existing.has(k)));
	for(const [i,t] of r.data.trials.entries())
	{
		const p=c.data.trials[i];assert.deepEqual([t.route,t.host,t.pass,t.sites,t.binding,t.trial.caller],[p.route,p.host,p.pass,p.sites,p.binding,p.trial.caller]);
		for(const stage of ["installed","relocated","reoccupied"])for(const linker of ["config","pkg"])
		{
			const a=t.trial[stage][linker],b=p.trial[stage][linker];assert.deepEqual([a.checks,a.stdout,a.exit],[b.checks,b.stdout,b.exit]);
		}
	}
	return ids;
}

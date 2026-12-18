/** @file Verify installed C and C++ Unit applications against the repaired SDK releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {unitInputs,unitContract,unitRow,unitRoutes,unitPasses} from "./successor-native-unit.mjs";
import {verifiedUnitPositions} from "./successor-native-unit-upload.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {verifiedRepairedSdkCases} from "./repaired-field-sdk-receipts.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
export const nativeUnitImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const evidence=f=>readFile(new URL("../../docs/evidence/"+f,import.meta.url));
/**
 * Collect distinct positions from installed native Unit clients.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedNativeUnitPositions(bytes,existing)
{
	const pins={c: "f4363b773338e7196fa5dbc512c421a600fcf74130438a85edaa215ba5b304e1",cpp: "8e0fa27c3eb291631f8a2622573211339255c4add3f493a7cbbc825e461e4b13"},ids=[];
	for(const [h,pin] of Object.entries(pins))
	{
		const raw=await bytes(h+"-unit-installs.json");assert.equal(sha256(raw),pin);
		ids.push(...checkNativeUnitConsumer(h,await nativeUnitParents(h),JSON.parse(raw),new Set([...existing,...ids])));
	}
	assert.equal(new Set(ids).size,4);return ids;
}
/**
 * Load the producer and control records for one native Unit host.
 *
 * @param host - Downstream language or runtime profile.
 */
export async function nativeUnitParents(host)
{
	assert.ok(["c","cpp"].includes(host));const s=host+"-callables",{parent: previous,caller}=await unitInputs(host);
	const prev=await evidence("successor-c601940/native-unit-hosted.json"),raw=await evidence("package-repair-f3376a0/"+s+"-sdk.json");
	assert.equal(sha256(prev),"a667d7b3ad512aedb41ae0056c366ec690cd4fb0950c4dc66d4ca74379a1d4ee");
	const control=JSON.parse(prev);await verifiedUnitPositions(control);
	verifiedRepairedSdkCases(s,raw,Buffer.from(canonicalJson(previous)));
	return {control,current: JSON.parse(raw),pin: sha256(raw),caller};
}
/**
 * Check a native Unit installation against its release records.
 *
 * @param host - Downstream language or runtime profile.
 * @param parents - Producer and control records for this host.
 * @param r - Installation evidence for the selected release.
 * @param existing - Positions already credited to other installations.
 */
export function checkNativeUnitConsumer(host,parents,r,existing)
{
	const {control,current,pin}=parents,ids=[];
	assert.deepEqual([r.scope,r.product,r.parent,r.image,r.compiler,r.hosted,r.rows.map(v=>v.route)],
		["installed-repaired-native-unit",product,pin,nativeUnitImage,control.compilers[host],current.hosted,unitRoutes]);
	checkNativeUnitTrials(host,parents,r.rows);
	for(const {route} of r.rows)
	{
		const id=[host,"unit",route,"callback-parameter"].join("/");assert.ok(!existing.has(id),"already credited: "+id);ids.push(id);
	}
	return ids;
}
/**
 * Compare both installed passes to the authenticated SDKs without awarding credit.
 *
 * @param host - Native profile.
 * @param parents - Authenticated releases sharing the same SDK rows.
 * @param rows - Actual caller replays.
 */
export function checkNativeUnitTrials(host,parents,rows)
{
	const {control,current}=parents;
	assert.deepEqual(rows.map(v=>v.route),unitRoutes);
	for(const {route,row,contract,trials} of rows)
	{
		const old=control.rows.find(v=>v.row.profile===host&&v.row.path===route);
		assert.deepEqual(row,unitRow(host,route,current.routes[route]));assert.deepEqual(row,old.row);
		assert.deepEqual(contract,unitContract);assert.deepEqual(Object.keys(trials).sort(),unitPasses);
		for(const p of unitPasses)
		{
			const trial=trials[p];checkValueTrial(trial,row,"unit",row.selected);
			for(const k of ["archive","binding","caller","receipt","manifest","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
				assert.deepEqual(trial[k],old.trials[p][k]);
		}
	}
}

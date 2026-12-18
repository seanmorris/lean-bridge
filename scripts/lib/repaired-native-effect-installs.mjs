/** @file Reconcile the eight original producer trials with four independent compiler-only downstream installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {effectUploads} from "./successor-effect-upload.mjs";
import {nativeEffectBuilds,nativeEffectControl} from "./repaired-native-effect-builds.mjs";
import {deliveryPositions} from "./successor-effect-sdk.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
const jobs={pulse: [49047374737,150867930341],journal: [49047373014,150867925187]};
const producer="972fb6b7b50ff49f54fb11e05a61619bd83a6d11",sum=v=>sha256(canonicalJson(v));
export const nativeEffectImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
export const nativeEffectReceipts={
	journal: {receipt: "37ee2fd37c83d5074449d7be819d3d829300b57c09136337d2780be566f46ab3",upload: 16648216011,log: "2b20649a6bb319d21fe43565663015d76a5150ffb8fd08a70c2041ea679493b4"}
	, pulse: {receipt: "3d975f59a0d47ae182cfc1997091c150ac64a8c25dc4e1516f594422123cdafa",upload: 16648465435,log: "1e2d91cc350981005257a436ac512428e71c2b6b3bcedc47782d3da1e1ee2d2c"}
};
/**
 * Verify a retained installation receipt for a native effect suite.
 *
 * @param suite - Selected application or signature suite.
 * @param raw - Bytes of the retained receipt.
 * @param existing - Positions already credited to other installations.
 */
export async function installedNativeEffectReceipt(suite,raw,existing)
{
	const pin=nativeEffectReceipts[suite];assert.equal(sha256(raw),pin.receipt);const r=JSON.parse(raw);
	assert.deepEqual([r.hosted.upload,r.hosted.log],[pin.upload,pin.log]);return repairedEffectPositions(suite,r,existing);
}
/**
 * Identify the producer of a repaired native effect suite.
 *
 * @param suite - Selected application or signature suite.
 */
export function repairedNativeEffectOrigin(suite)
{
	assert.ok(Object.hasOwn(jobs,suite));const [run,job]=jobs[suite];
	return {...effectUploads[suite],scope: "repaired-stock-native-"+suite,lane: {...effectUploads[suite].lane,verifier: producer,artifactProduct: workshopPackageProduct,tag: "repaired-sites-"+suite,run,job}};
}
/**
 * Return distinct positions covered by repaired effect consumers.
 *
 * @param suite - Selected application or signature suite.
 * @param r - Installation evidence for the selected release.
 * @param existing - Positions already credited to other installations.
 */
export async function repairedEffectPositions(suite,r,existing)
{
	const {spec,scope,lane}=repairedNativeEffectOrigin(suite),old=await nativeEffectControl(suite);
	const {product,verifier,hosted,roots,rows,trials,deployments,captures,captureHash,comparison,installs,image}=r;
	assert.deepEqual([r.scope,r.suite,product,verifier,hosted.run,hosted.job,hosted.attempt,image],[scope,suite,workshopPackageProduct,producer,lane.run,lane.job,1,nativeEffectImage]);
	assert.match(hosted.log,/^[a-f0-9]{64}$/u);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok([hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0)&&hosted.bytes<=lane.maxMiB*2**20);
	assert.notEqual(hosted.upload,old.hosted.upload);
	assert.equal(captureHash,nativeEffectBuilds(suite,captures,rows,old));assert.equal(comparison,sum({product,verifier,roots,rows,trials,captures,captureHash}));
	for(const table of [roots,trials,deployments])assert.deepEqual(Object.keys(table).sort(),["first","second"]);
	for(const pass of ["first","second"])
	{
		assert.equal(roots[pass].length,4);for(const h of roots[pass])assert.match(h,/^[0-9a-f]{64}$/u);assert.deepEqual(trials[pass],deployments[pass].map(sum));
	}
	assert.equal(new Set(Object.values(roots).flat()).size,8);assert.equal(installs.length,4);
	const ids=deliveryPositions(spec,rows,deployments);
	for(const [i,row] of rows.entries())
	{
		checkValueTrial(installs[i],row,suite,row.selected);spec.checkTrial?.(installs[i]);
		for(const id of [row.caller,row.cmake,row.stdout])assert.match(id,/^[0-9a-f]{64}$/u);
	}
	assert.deepEqual(ids,old.positions);assert.deepEqual(ids,r.positions);for(const id of ids)assert.ok(!existing.has(id),id);return ids;
}

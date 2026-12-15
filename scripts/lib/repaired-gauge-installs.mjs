/** @file Verify the four Gauge SDK packages via stock link interfaces, library providers and component initialization order. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {gaugeNative} from "./successor-gauge-contract.mjs";
import {gaugePositions,checkGaugeTrial} from "./successor-native-host-fields.mjs";
import {originalGaugeSdk,checkGaugeRebuild} from "./repaired-gauge-builds.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedNativeHostVerifier} from "./repaired-native-host-verifier.mjs";
const hash=v=>sha256(canonicalJson(v));
export const gaugeRepairVerifier=repairedNativeHostVerifier;
/**
 * Check the installed Gauge applications against the producer receipt.
 *
 * @param producer - Verified producer receipt.
 * @param receipt - Authenticated package receipt.
 */
export async function checkGaugeInstalls(producer,receipt)
{
	const old=await originalGaugeSdk(),repair=producer.product===workshopPackageProduct;
	if(!repair)assert.deepEqual(producer,old);
	else
	{
		assert.deepEqual([producer.scope,producer.verifier,producer.hosted.attempt],["repaired-installed-host-fields",gaugeRepairVerifier,1]);
		for(const k of ["run","job","upload"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==old.hosted[k]);
		const {product,verifier,passes,builds}=producer;assert.equal(hash({product,verifier,passes,builds}),producer.comparison);
		assert.equal(builds.length,8);let i=0;const roots=new Set();
		for(const pass of ["first","second"])for(const e of passes[pass])checkGaugeRebuild(old,pass,e,builds[i++],roots);assert.equal(roots.size,24);
	}
	assert.deepEqual(gaugePositions(producer.passes),old.positions);assert.deepEqual(producer.positions,old.positions);
	assert.deepEqual([receipt.scope,receipt.product,receipt.image,receipt.compilers,receipt.producer,receipt.hosted],["independent-c-cpp-gauge-fields",producer.product,nativeUnitImage,stockNativeCompilers,hash(producer),producer.hosted]);
	assert.equal(receipt.applications.length,4);
	for(const [i,{caller,trial,host,route}] of receipt.applications.entries())
	{
		const {row,selected}=producer.passes.first[i];assert.deepEqual([host,route,caller],[row.host,row.route,gaugeNative[row.host].caller]);checkGaugeTrial(trial,row,selected);
		for(const pass of ["first","second"])for(const k of ["archive","caller","receipt","manifest","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
			assert.deepEqual(trial[k],producer.passes[pass][i].trial[k]);
	}
	return old.positions;
}

/**
 * Compare both Gauge installations and credit distinct field positions.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param current - Producer record for the current release.
 * @param repaired - Installation receipt for the repaired release.
 * @param existing - Positions already credited to other installations.
 */
export async function qualifyGaugeReleases(control,current,repaired,existing)
{
	assert.equal(current.product,workshopPackageProduct);
	assert.deepEqual(current.hosted,{
		run: 49077324828
		, job: 150964215955
		, attempt: 1
		, upload: 16660872172
		, bytes: 206821213
		, digest: "sha256:e7e071319e1ca3776023e8c6c3af8d4cb5575b0738fc7814c5631094fb060971"
		, log: "301d2a43c1eaea69cc26849f4d2459948952640f4b17f2a5444e155a2c39bebb"});
	const before=await checkGaugeInstalls(await originalGaugeSdk(),control),ids=await checkGaugeInstalls(current,repaired);
	assert.deepEqual(ids,before);assert.equal(ids.length,4);
	for(const [i,r] of repaired.applications.entries())
	{
		const old=control.applications[i];assert.deepEqual([r.host,r.route,r.caller],[old.host,old.route,old.caller]);
		// Each fresh consumer build records its own executable hashes. Relocation reuses those same executables.
		for(const k of ["archive","manifest","binding","caller","receipt","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
			assert.deepEqual(r.trial[k],old.trial[k]);
	}
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
/**
 * Validate the retained Gauge receipts and return their installed field positions.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedGaugeFields(bytes,existing)
{
	const read=async(name,digest)=>{const raw=await bytes("native-gauge-"+name+".json");assert.equal(sha256(raw),digest);return JSON.parse(raw);};
	return qualifyGaugeReleases(await read("install-control","7688ec9614f4cb1f1060d464f559cc532b51dab5a59de2fb0913fdbd20eaa008"),
		await read("producer","77c511069317ebaa71e75fa4218a1af1a7bf5e869be5c7509958cd9662cb5e9e"),
		await read("installs","cbc901df66bd3a421b36b5e305a683d598edc420276fbc85872720b00859bd22"),existing);
}

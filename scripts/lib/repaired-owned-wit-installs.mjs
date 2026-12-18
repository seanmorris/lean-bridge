/** @file Require independent pkg-config and CMake consumers for all four Wasmtime ownership SDKs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {verifiedOwnedWitPositions} from "./successor-owned-wit-upload.mjs";
import {ownedRoutes} from "./successor-wit-owned.mjs";
/**
 * Bind the secondary offline installations to the same SDKs, exports and runtime libraries as the primary run.
 *
 * @param record - Original builds and fresh independent installations.
 * @param repair - Require the proper candidate, job, and route-specific build evidence.
 */
export async function checkOwnedWitInstalls(record,repair)
{
	const {build,installs,image}=record;
	assert.match(image,/^sha256:[0-9a-f]{64}$/u);
	if(!repair)assert.equal(sha256(canonicalJson(build)),"543e0415612a16d82b87703277885ca29198b99cd8393b98be1ef90625cc59f0");
	const positions=await verifiedOwnedWitPositions(build,repair);
	assert.deepEqual(installs.map(v=>v.route),ownedRoutes);
	for(const [i,{route,receipt,archive,trial}] of installs.entries())
	{
		const r=build.rows[i];assert.deepEqual([route,receipt,archive],[r.path,r.receipt,r.archive.sha256]);
		checkValueTrial(trial,r,"owned-wit",build.libraries[route]);
	}
	return positions;
}

/**
 * Identify exactly the newly qualified type sites, independently of the historical receipts' coverage.
 *
 * @param control - Preserved independent historical CMake and pkg-config installations.
 * @param current - Repaired producer with its own original upload and independent installations.
 * @param existing - Sites already covered by other repaired packages.
 */
export async function repairedOwnedWitPositions(control,current,existing)
{
	assert.equal(sha256(control),"ba302ef898b7529fa633bc53362494d88abaf3a97629c7cff9396b18020855b1");
	const old=JSON.parse(control),r=JSON.parse(current),prior=await checkOwnedWitInstalls(old,false),positions=await checkOwnedWitInstalls(r,true);
	assert.deepEqual(positions,prior);assert.equal(positions.length,24);assert.equal(r.image,old.image);
	assert.notEqual(r.build.hosted.upload,old.build.hosted.upload);
	assert.deepEqual(r.build.hosted,{run: 49020360161,job: 150780266718,attempt: 1,upload: 16637217226,bytes: 247403096,digest: "sha256:c3502f2c90ad8dc5c54c8b0f83e87a8cdf37b842a62aed7cbcff9d5969ae6f1a",log: "4d7b393fcba7a5b7dc3e60f6b83976bb8c7c117e2eb0b343c73018b0d512b864"});
	for(const [i,row] of r.build.rows.entries())
	{
		assert.deepEqual(row,old.build.rows[i]);assert.deepEqual(r.build.libraries[row.path],old.build.libraries[row.path]);
		const {binaries: now,...actual}=r.installs[i].trial,{binaries: priorBins,...priorTrial}=old.installs[i].trial;
		// CMake creates a fresh downstream executable. Each trial separately proves it was moved unchanged.
		assert.equal(now.pkg,priorBins.pkg);assert.deepEqual(actual,priorTrial);
	}
	for(const k of positions)assert.ok(!existing.has(k),k);
	return positions;
}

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

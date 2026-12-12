/** @file Compare the independent stock SDK installs and executions to the earlier proven application contracts. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkNativeFunctionInstalls} from "./repaired-native-function-installs.mjs";
import {verifiedNativeFunctionPositions} from "./successor-native-functions-upload.mjs";
/**
 * Bind both sets of downstream applications to the terminal first-attempt run and its exact SDK archive.
 *
 * @param h - Origin authenticated during original upload replay.
 */
export function checkRepairedNativeFunctionsOrigin(h)
{
	assert.deepEqual(h,{
		run: 49011708355,job: 150752315640,attempt: 1
		, upload: 16633482759,bytes: 339948792
		, digest: "sha256:5be4b9fdc292390226edf6989fffded5a9db8a21203b4a2c681530ecde403205"
		, log: "d166a8cac8f81f942bc26db82a4b4e7c778275464a41fcddda11d17a9ef1aeff"
	});
}
/**
 * Validate original control installs without counting their positions as repaired.
 *
 * @param previous - Authenticated historical stock SDKs.
 * @param controls - Independent executions of their original public applications.
 */
export function nativeFunctionControls(previous,controls)
{
	assert.equal(sha256(previous),"425ec319e1d3f59300a900e24a43df6c85f011deb2f6072bb6d8b12170372924");
	assert.equal(sha256(controls),"81ea2b01973a29d14f5c5d7e6f09a863d9457fad782040dc519e3af26ce00535");
	const old=JSON.parse(previous),c=JSON.parse(controls);verifiedNativeFunctionPositions(old);
	assert.deepEqual([c.scope,c.parent,c.product],["historical-stock-native-function-installs",sha256(previous),old.product]);
	checkNativeFunctionInstalls(old,c.rows);return old;
}
/**
 * Verify the exact repaired source and all five native application positions, excluding Tariff field callers.
 *
 * @param previous - Approved earlier native upload receipt.
 * @param controls - Independent earlier installations of the same six SDKs.
 * @param r - Authenticated repaired upload and local stock executions, pinned as a whole by the ledger.
 * @param existing - Previously credited repaired positions.
 */
export function repairedNativeFunctionPositions(previous,controls,r,existing)
{
	checkRepairedNativeFunctionsOrigin(r.hosted);
	const old=nativeFunctionControls(previous,controls),ids=verifiedNativeFunctionPositions(r,true);
	checkNativeFunctionInstalls(r,r.independent);assert.deepEqual(ids,old.positions);assert.equal(r.test,old.test);
	for(const [i,v] of r.rows.entries())
	{
		const p=old.rows[i];for(const key of ["route","host","tree","binding","contract"])assert.deepEqual(v[key],p[key],key);
		for(const pass of ["first","second"])for(const key of ["sources","output","leanSourceSha256","reviewedSourceSha256"])
			assert.deepEqual(r.observations[pass][i][key],old.observations[pass][i][key],key);
	}
	assert.ok(ids.every(k=>!existing.has(k)));return ids;
}

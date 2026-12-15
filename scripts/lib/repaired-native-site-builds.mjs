/** @file Preserve the original C/C++ case boundaries and authenticate each actual repaired compiler invocation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {recursiveBuildRoots} from "./repaired-recursive-sdk.mjs";
import {verifiedNestedSdkPositions} from "./successor-native-nested-upload.mjs";
export const nativeSitePins={
	"nested-records": "58ec790833904182ea35b845a6f8810078fc74365e2744dda551047d37ee31bb"
	, specializations: "91edd6107af1f88ecbd49ed510261f458948348b91e198512ea3977c9ce57363"
	, "subtype-scalar": "478f049ce930b147ebc95d304f1b7969e36ee21a70ac9ffb8f0842a7767a6bd3"
	, "subtype-field": "0a79d2e94c1f763d3738f1410ad1e1baae012e7dbb11baef9f0a4570f71dfdda"
	, aliases: "d6e41b0b421143a844499c4d432dad705cc15b54e008eeeb70feba3ff7e8b7ed"
	, lists: "adc09599ba169159db18e15ed0c436aa47dec4ae7786e38ebf8c8751d125daca"
	, "fixed-fin": "22f197ce425b08ce8a00c9de03b497340ad080cd7edf9db4306c82811ff02a69"
	, "fin-callback-input": "a9f8e3193381bc8c97cfef4c562c03f95d113b37b83ce81d7f35a0db871abdb1"
	, "fin-callback-reply": "1cfd8eef0a5183a70c983172d2ff3a01d5a3e1e13dee674b4b6ec0a7d7241471"
	, "recursive-field": "60e90ec404d87cf6e4c5272242333e2841a2c38efd167d0a424c92427533b389"
};
/**
 * Return the authenticated control for this suite, never a sibling's package or install results.
 *
 * @param suite - Selected application or signature suite.
 */
export async function nativeSiteControl(suite)
{
	assert.ok(Object.hasOwn(nativeSitePins,suite));const stem=suite==="nested-records"?"nested-sdk":suite;
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/native-"+stem+"-hosted.json",import.meta.url));
	assert.equal(sha256(b),nativeSitePins[suite]);const r=JSON.parse(b);await verifiedNestedSdkPositions(r,suite);return r;
}
/**
 * Bind four disjoint, uncached build calls to independently authenticated SDK archives.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 * @param control - Original installation results used as the comparison baseline.
 */
export function nativeSiteBuilds(captures,rows,control)
{
	const rootHash=recursiveBuildRoots(captures,rows);
	assert.equal(control.rows.length,4);
	for(const [i,r] of rows.entries())
		for(const key of ["profile","path","tree","caller","header","sites","checks","stdout","binding"])
			assert.deepEqual(r[key],control.rows[i][key],key);
	return rootHash;
}

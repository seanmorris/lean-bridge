/** @file Pin the application sources and both Lean authors separately from the packaging and host evidence. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directSubtypeKeys} from "./candidate-direct-subtype-receipts.mjs";
import {subtypeInputs,subtypePins} from "./candidate-direct-subtype.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const subtypeHistoryPin="06f9c782406b1b3326985670876947f79a0b2e1680d90df6c97dd736d5ddb29b";
const helper="tests/helpers/copied-fixture-install.mjs",original="d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5",updated="d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707";
/**
 * Load the original direct Subtype control.
 */
export async function originalDirectSubtype()
{
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/native-direct-subtype.json",import.meta.url));
	assert.equal(sha256(b),subtypeHistoryPin);const r=JSON.parse(b);assert.equal(directSubtypeKeys(r,"native").length,8);return r;
}
/**
 * Recover the author sources for the repaired Subtype build.
 *
 * @param old - Original package record for the same author routes.
 */
export function repairedSubtypeSources(old)
{
	assert.equal(sha256(canonicalJson(old)),subtypePins.sources);assert.equal(old[helper],original);
	// The only changed helper branch calls pkg-config and places the C, C++ or WIT executable in bin/.
	return {...old,[helper]: updated};
}
/**
 * Prepare the direct Subtype build inputs from the pinned checkout.
 *
 * @param cwd - Working directory of the source checkout.
 */
export async function repairedDirectInputs(cwd)
{
	const old=await originalDirectSubtype(),i=await subtypeInputs(cwd,undefined,undefined,workshopPackageProduct);
	for(const row of Object.values(old.records))assert.deepEqual(i.sources,repairedSubtypeSources(row.group.sources));
	return i;
}

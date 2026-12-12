/** @file Separate earlier installed ownership controls from the repaired C and C++ package sets. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {verifiedOwnershipPositions} from "./successor-owned-native.mjs";
import {checkOwnerInstalls} from "./repaired-owner-installs.mjs";
/**
 * Bind all eight rebuilt public callers to the exact earlier handoffs and their original deployments.
 *
 * @param earlier - Original completed and authenticated hosted receipt.
 * @param controls - Independent clean and relocated earlier installations.
 */
export function historicalOwnerInstalls(earlier,controls)
{
	const previous=sha256(earlier);assert.equal(previous,"ff37a49a1109d481aee6ad0942801b38d26913a025aebcf0f4b921343270bff7");
	assert.equal(sha256(controls),"259bf7f0669abee5e7782c5039f05b42e3a28df3ccd1c8f2acc007f6b2433113");
	const old=JSON.parse(earlier),c=JSON.parse(controls);verifiedOwnershipPositions(old);
	assert.deepEqual([c.scope,c.parent],["historical-stock-native-ownership-installs",previous]);checkOwnerInstalls(old,c.independent);return old;
}

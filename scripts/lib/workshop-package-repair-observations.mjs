/** @file Authenticate installed observations from the corrected author CLI's Workshop packages. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {workshopInstalledPositions} from "./successor-workshop-object-positions.mjs";
import {workshopSettlementPositions} from "./successor-workshop-settlement-positions.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const originalWorkshopReceiptSha="ecb3b1ba6a4828d435f6b7c9579bad6a2ea043abdb096c29d9b6bdfa26224c1d";
/**
 * Admit only independently checked public object crossings from the original repaired release uploads.
 *
 * @param raw - Exact bytes of the independently reconstructed repaired receipt.
 */
export function repairedWorkshopCases(raw)
{
	assert.equal(sha256(raw),originalWorkshopReceiptSha);
	const r=JSON.parse(raw);
	assert.deepEqual(r.hosted,{run: 48958990920,job: 150583544539,attempt: 1,conclusion: "success",upload: 16610168510,bytes: 3310840,digest: "sha256:f79ac9836b5eb273a4f71f54d6280865f94f4c25d8ae1bad0227bfcd25293dbc"});
	assert.equal(r.log,"b2943fd0eaba089022d03aa0c81ba4061802d4e1d82ba668189035bdabaa3954");
	const ids=workshopInstalledPositions(r);assert.deepEqual(ids,r.positions);return ids;
}

/**
 * Admit the downstream task job only against the same original four Workshop builds.
 *
 * @param parentRaw - Exact bytes of the fixed product's independently verified package receipt.
 * @param raw - Reconstructed receipt for the separate downstream task/cancellation job.
 */
export function repairedWorkshopSettlementCases(parentRaw,raw)
{
	assert.equal(sha256(parentRaw),originalWorkshopReceiptSha);
	assert.equal(sha256(raw),"a6ac5e1fccd6bcd78a81f8a3f8f143c002f1c698804b6b873f708aae270b8a61");
	const r=JSON.parse(raw),producer="c71896a23fc1713e02f81bdac093da85b14b9af3";
	assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier,r.report.verifier],[1,"independent-fixed-workshop-settlements",workshopPackageProduct,producer,producer]);
	assert.deepEqual(r.hosted,{run: 48960206913,job: 150587413050,attempt: 1,conclusion: "success",upload: 16610598618,bytes: 4748,digest: "sha256:29af69a525bec124994881e7bd702d2717b4c0cfae9f05aae6fb952b5b50f621"});
	assert.equal(r.log,"29ccc8253a0eb236e8cd89eb075f7966aad6ac7113984a45557216fef334810d");
	const ids=workshopSettlementPositions(JSON.parse(parentRaw),r.report,r.local);assert.deepEqual(ids,r.positions);return ids;
}

/**
 * Preserve earlier verified behavior without silently transferring it to a different commit.
 *
 * @param earlier - Installed observations from the prior product's full worklist.
 * @param absent - Installable cases that the prior product has not verified.
 * @param current - Independently verified cases on the repaired product.
 */
export function partitionRepairProgress(earlier,absent,current)
{
	const old=new Set(earlier),unseen=new Set(absent),now=new Set(current);
	assert.equal(old.size,earlier.length);assert.equal(unseen.size,absent.length);assert.equal(now.size,current.length);
	for(const id of old)assert.ok(!unseen.has(id));
	for(const id of now)assert.ok(old.has(id)||unseen.has(id),id);
	const both=current.filter(id=>old.has(id)).length,repairOnly=now.size-both,oldOnly=old.size-both,neither=unseen.size-repairOnly;
	return {installable: old.size+unseen.size,verifiedOnRepair: now.size,verifiedOnBoth: both,earlierOnly: oldOnly,repairOnly,unverifiedOnBoth: neither,needsRepairedEvidence: oldOnly+neither};
}

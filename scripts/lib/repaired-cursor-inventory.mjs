/** @file Qualify only the asynchronous iterator signature actually exercised through the four repaired installs. */
import assert from "node:assert/strict";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {repairedCursorProducer} from "./candidate-npm-gap-origin.mjs";
import {checkInstalledCursorPressure,compareCursorPressure} from "./installed-cursor-pressure.mjs";
/**
 * Derive the ten installed signature cases from the authenticated first-attempt release and its independent replay.
 *
 * @param previous - Pinned original Workshop cursor receipt and author/binding identities.
 * @param receipt - Complete hosted and independently reinstalled demand/cancel/settle observations.
 * @param existing - Already qualified installable positions on the repaired product.
 */
export function repairedCursorPositions(previous,receipt,existing)
{
	assert.equal(receipt.scope,"reinstalled-repaired-cursor-pressure");
	assert.deepEqual(receipt.provenance,{run: 49004820021,job: 150729804464,attempt: 1,upload: 16630196905,bytes: 3286390,digest: "sha256:0c65c3c57a894657661d8aee8f4d2295e62ed83162100f61763f0c33fec2cbb4",log: "dfeba47626fa59aeb3850c0f51f72a761b685c26123724055cc0b43dad78c99c"});
	for(const r of [receipt.hosted,receipt.independent])
	{
		assert.equal(r.verifier,repairedCursorProducer);checkInstalledCursorPressure(previous,r,false);
	}
	compareCursorPressure(receipt.hosted,receipt.independent);
	const ids=receipt.independent.builds.rows.flatMap(({route})=>npmContractProfiles.map(h=>[h,"async-iterator",route==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/"))).sort();
	assert.equal(new Set(ids).size,10);assert.ok(ids.every(id=>!existing.has(id)));return ids;
}

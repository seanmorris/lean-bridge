/** @file Check independent build markers and the separate, deduplicated second upload. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * Reject cache reuse and repeated project or output roots, even between authoring routes.
 *
 * @param marker - The independently uploaded build marker.
 * @param record - The marker committed to by the comparison log.
 * @param receipt - Digest of the verified package set.
 * @param roots - All build roots already used by this run.
 */
export function checkBuildMarker(marker,record,receipt,roots)
{
	assert.deepEqual(marker,record);
	assert.deepEqual(Object.keys(marker).sort(),["output","policy","project","receipt"]);
	assert.deepEqual([marker.policy,marker.receipt],["off",receipt]);
	for(const id of [marker.project,marker.output])
	{
		assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id),"Repeated independent build root");roots.add(id);
	}
}

/**
 * Only deduplicate the archives when the second upload identifies exactly the same release.
 *
 * @param first - Full package set previously verified against its archives.
 * @param second - Independently authenticated second receipt upload.
 * @param receipt - Expected digest from the second build.
 */
export async function checkSecondReceipt(first,second,receipt)
{
	const name="package-set-receipt.json",files=[name,name+".sha256"];
	assert.deepEqual((await readdir(second)).sort(),files);
	for(const file of files)
	{
		const bytes=await readFile(join(second,file));assert.deepEqual(bytes,await readFile(join(first,file)));
		if(file===name)assert.equal(sha256(bytes),receipt);
	}
}

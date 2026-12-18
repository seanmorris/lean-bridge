/** @file Only count the recursive value positions observed on both builds and named, independent restores. */
import assert from "node:assert/strict";
import {portableRecursivePositions} from "./candidate-portable-recursive-cells.mjs";
import {checkRecursiveTrace,repairedRecursiveVerifier} from "./candidate-portable-recursive-replay.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Require both CPython versions, MRI and Cargo/Rust on both author routes.
 *
 * @param r - Reconstructed builds, originals and independent local restores.
 */
export function repairedRecursiveReceiptPositions(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"reinstalled-named-repaired-portable-recursive",workshopPackageProduct,repairedRecursiveVerifier]);
	assert.deepEqual(r.hosted,{
		run: 48965725934
		, job: 150604949141
		, attempt: 1
		, conclusion: "success"
		, uploads: {
			ordinary: {id: 16613491523,bytes: 155206310,digest: "sha256:6440806dcd1e6f5fd8d172197dd6897ba48ce41fc1548c2aecfceb6c6fcf2441"}
			, reviewed: {id: 16612534351,bytes: 155494471,digest: "sha256:d0412f046416f07b8b5eebb3a14259183b566dfd720afee92273916f051c3625"}
		}
	});
	assert.equal(r.log,"3bafe3b939eddb59216f94b31d52e7dc9af32e4679dc4072d4b955a9bce31b7e");
	const ids=portableRecursivePositions(r);assert.deepEqual(r.qualified,["python","ruby","rust"]);
	for(const b of r.routes)
	{
		assert.deepEqual(Object.keys(b.local).sort(),r.qualified);
		for(const host of r.qualified)
		{
			const row=b.rows[host],local=host==="python"?b.local[host]:[b.local[host]];assert.equal(local.length,row.runs.length);
			for(const [i,t] of local.entries())
			{
				checkRecursiveTrace(host,t,row);comparePortableInstalls(host,row.runs[i],t);
				assert.deepEqual(t.resolution.requested,["structured-api"+(host==="python"?"==":"=")+"1.0.0"]);
			}
		}
	}
	return ids;
}

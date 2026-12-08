/** @file Historical position qualifications; never a source of candidate release credit. */
import assert from "node:assert/strict";

const qualifications = {
	identity: [1221,"host-worker-qualification-20261125","1e119d1b528bde32d73b6d66da71ebdcb00981d0",["resource","host-object","closure","callback"]]
	, effect: [1222,"effect-failure-crosswalk-20261126","303408cf3401ef8eec2d9dae25438d4e9c07f7a9",["io","eio","declared-error"]]
	, delivery: [1223,"async-delivery-crosswalk-20261125","fc6a7e5d26d3a24c24bb7024bae3d2e33719caf1",["task","cancellation","iterator","async-iterator"]]
};

/**
 * Match the scope of the three closed position reviews against the candidate inventory.
 * Only the pinned report's family, profiles, routes and positions qualify. A new report
 * or inventory requires review. This deliberately returns no installed receipt IDs.
 *
 * @param doc - Pinned type inventory.
 * @param blobAt - Resolve a document path at the candidate commit to its Git blob.
 */
export function priorQualifications(doc, blobAt)
{
	const profiles = ["perl","node-javascript","node-typescript","browser-javascript","browser-react","browser-worker","php-native","php-wasm","dotnet","java","kotlin","ruby","python","rust","c","cpp","wit-wasi"];
	assert.deepEqual(doc.profiles.map(p=>p.id).sort(),profiles.sort());
	assert.deepEqual([...doc.paths].sort(),["ordinary-source","reviewed-ir"]);
	const result = new Map();
	for(const [family,[vo,stem,blob,shapes]] of Object.entries(qualifications))
	{
		const path = "docs/evidence/"+stem+".md";
		assert.equal(blobAt(path),blob,"Unreviewed qualification: "+path);
		assert.equal(doc.families[family].owner,vo);
		assert.deepEqual(doc.shapes.filter(s=>s.family===family).map(s=>s.id).sort(),[...shapes].sort());
		assert.deepEqual([...doc.families[family].positions].sort(),family==="identity"
			? ["callback-parameter","callback-result","field","parameter","result"] : ["signature"]);
		result.set(family,{vo,path,blob});
	}
	return result;
}

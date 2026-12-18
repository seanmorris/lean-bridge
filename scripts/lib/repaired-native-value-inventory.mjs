/** @file Attribute only new C/C++ cases from two installed suites on the same repaired release. */
import assert from "node:assert/strict";
import {nativeValueDeliveries,valueParents} from "./repaired-native-value-deliveries.mjs";

const uploads={
	collections: [150698209271,16625809346,215053742,"66ba12ce9a83ecb2a0b4b109139b144a44001541950de5264a52f6a128022d3d"]
	, compounds: [150698209482,16627255617,215226730,"753bf1113129688f9ebaea6562b3b22e5347b7fc775cbd71510d7e5bb664e201"]
};
const routes=["ordinary-source","reviewed-ir"],profiles=["c","cpp"];
/**
 * Compare independent installs, allowing only the known overlaps with other callers.
 *
 * @param parents - Original authenticated collections and compounds receipts.
 * @param bundle - Repaired receipts assembled after both jobs passed.
 * @param existing - Positions from previously admitted repair suites.
 */
export function repairedNativeValueInventory(parents,bundle,existing)
{
	assert.equal(bundle.scope,"reinstalled-repaired-native-values");assert.deepEqual(Object.keys(bundle.suites).sort(),Object.keys(valueParents).sort());
	const positions=new Set(),repeated=[],logs=new Set();
	for(const [suite,[job,upload,bytes,digest]] of Object.entries(uploads))
	{
		const r=bundle.suites[suite];assert.equal(r.suite,suite);
		assert.deepEqual(r.hosted,{run: 48995072508,job,attempt: 1,conclusion: "success",upload,bytes,digest: "sha256:"+digest});
		assert.deepEqual(r.changes,nativeValueDeliveries(parents[suite],r,false));logs.add(r.log);
		for(const id of r.observedPositions)
		{
			if(positions.has(id))repeated.push(id);positions.add(id);
		}
	}
	assert.equal(logs.size,2);
	const keys=(shapes,sites)=>profiles.flatMap(h=>shapes.flatMap(s=>routes.flatMap(r=>sites.map(p=>[h,s,r,p].join("/"))))).sort();
	assert.deepEqual(repeated.sort(),keys(["array"],["field"]));
	const ids=[...positions].sort();assert.deepEqual(ids,bundle.positions);
	assert.deepEqual(ids.filter(id=>existing.has(id)),keys(["option","result","tuple"],["parameter","result"]));
	return ids.filter(id=>!existing.has(id));
}

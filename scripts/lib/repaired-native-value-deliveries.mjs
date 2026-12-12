/** @file Separate archive identity from observed C/C++ value behavior on the old and repaired products. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {repairedValueInputs} from "./repaired-native-value-inputs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedValueProducer="62c094a27838126e24627b35b3dd2b269e7f3fae";
export const valueParents={
	collections: "3fe1503d9492f14c671f474bb8a064df37192a931992b770f070113bab188364"
	, compounds: "9f5a4c025c6795dc6e6024e21e1b50d1db7237390aa164de6e26c1041d000130"
};
/**
 * Require both stock link interfaces to run the expected caller with this release's actual libraries.
 *
 * @param prior - Pinned earlier release.
 * @param r - Fresh independent install controls or repaired observations.
 * @param historical - Only historical mode accepts the earlier upload.
 */
export function nativeValueDeliveries(prior,r,historical)
{
	const suite=r.suite,old=JSON.parse(prior);assert.equal(sha256(prior),valueParents[suite]);assert.equal(r.parent,valueParents[suite]);
	assert.match(r.log,/^[a-f0-9]{64}$/u);assert.equal(r.fresh.length,4);
	let rows;
	if(historical)
	{
		assert.equal(r.scope,"historical-native-value-install-controls");assert.deepEqual(r.hosted,old.hosted);rows=old.rows;
	}
	else
	{
		assert.deepEqual([r.scope,r.product,r.verifier,r.inputs,r.hosted.attempt,r.hosted.conclusion],["repaired-native-value-installs",workshopPackageProduct,repairedValueProducer,repairedValueInputs[suite],1,"success"]);
		for(const k of ["job","run","upload","bytes"])assert.ok(Number.isSafeInteger(r.hosted[k])&&r.hosted[k]>0);
		assert.notEqual(r.hosted.upload,old.hosted.upload);assert.match(r.hosted.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.deepEqual(r.observedPositions,old.observedPositions);rows=r.rows;
	}
	assert.equal(rows.length,4);const changed=[];
	for(const [i,row] of rows.entries())
	{
		const before=old.rows[i],f=r.fresh[i];assert.deepEqual([f.path,f.profile],[row.path,row.profile]);
		for(const k of ["path","profile","caller","checks","stdout","source","header","binding","model","positions","libraries"])assert.deepEqual(row[k],before[k]);
		assert.deepEqual(Object.keys(f.selected).sort(),row.libraries.toSorted());checkValueTrial(f.trial,row,suite,f.selected);
		changed.push({route: row.path,profile: row.profile,earlier: before.archive.sha256,current: row.archive.sha256,changed: ["archive","manifest","runtime","receipt"].filter(k=>canonicalJson(row[k])!==canonicalJson(before[k]))});
	}
	return changed;
}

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
/**
 * Inspect the executed ownership sites, not just the package names or the number of successful checks.
 *
 * @param earlier - Original package and caller evidence.
 * @param controls - Independent earlier installations.
 * @param r - Repaired upload with its own independent consumer trials.
 * @param existing - Previously credited cells.
 */
export function repairedOwnerPositions(earlier,controls,r,existing)
{
	const old=historicalOwnerInstalls(earlier,controls);
	assert.deepEqual(r.hosted,{run: 49013456387,job: 150757961239,attempt: 1,upload: 16634222781,bytes: 433853588,digest: "sha256:385ecc8f5a358713053b0c102b4c1a9cdf89ff775f22db8ffea54a95b48aa5e1",log: "7cac7555ea1ff1d63fe420f2dbcfb13699fb561480f7f46fced02dad7d281dfd"});
	const positions=verifiedOwnershipPositions(r,true);checkOwnerInstalls(r,r.independent);assert.deepEqual(positions,old.positions);assert.ok(positions.every(k=>!existing.has(k)));
	const deliveries=[];
	for(const [i,s] of r.results.first.sites.entries())
	{
		const p=old.results.first.sites[i];
		for(const key of ["route","source","tree","binding","contract","sites"])assert.deepEqual(s[key],p[key],key);
		for(const h of ["c","cpp"])
		{
			for(const key of ["caller","checks","api",...h==="cpp"?["cpp"]:[]])assert.deepEqual(s.clients[h][key],p.clients[h][key],key);
			deliveries.push({route: s.route,host: h,earlier: p.clients[h].archive,repaired: s.clients[h].archive,runtimeChanged: s.runtime!==p.runtime});
		}
	}
	return {positions,deliveries};
}

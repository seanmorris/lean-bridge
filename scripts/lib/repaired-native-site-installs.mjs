/** @file Reconcile the actual SDK build calls with the original public programs in two independent stock Linux consumers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeSiteBuilds,nativeSiteControl} from "./repaired-native-site-builds.mjs";
import {stockSdkReplaySpec} from "./successor-native-nested-upload.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedSiteProducer="85ca11af896161e125fab8852c9fdadfb3c7a8e6";
/**
 * Select exactly one fixture's hosted job, never a grouped or branch-triggered build.
 *
 * @param suite - Selected application or signature suite.
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 */
export function repairedSiteOrigin(suite,run,job)
{
	assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {...stockSdkReplaySpec(suite).lane,verifier: repairedSiteProducer,artifactProduct: workshopPackageProduct,tag: "repaired-sites-"+suite,run,job};
}
/**
 * Check all four original releases in both primary builds and four independent package installations.
 *
 * @param r - Installation evidence for the selected release.
 * @param suite - Selected application or signature suite.
 * @param origin - Verified producer and upload identities.
 */
export async function repairedSitePositions(r,suite,origin)
{
	const spec=stockSdkReplaySpec(suite),old=await nativeSiteControl(suite),hash=v=>sha256(canonicalJson(v));
	const {product,verifier,trees,roots,rows,trials,captures,rootHash,deployments,installs,hosted}=r;
	assert.deepEqual([r.scope,r.suite,product,verifier,trees,hosted.run,hosted.job,hosted.attempt],
		["repaired-stock-native-sites",suite,workshopPackageProduct,repairedSiteProducer,old.trees,origin.run,origin.job,1]);
	assert.match(r.image,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.log,/^[a-f0-9]{64}$/u);
	assert.ok([hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0)&&hosted.bytes<=spec.lane.maxMiB*2**20);
	assert.equal(rootHash,nativeSiteBuilds(captures,rows,old));
	assert.equal(r.comparison,hash({product,verifier,trees,roots,rows,trials,captures,rootHash}));
	const passes=["first","second"];
	for(const table of [roots,trials,deployments])assert.deepEqual(Object.keys(table).sort(),passes);
	for(const pass of passes)
	{
		assert.deepEqual(Object.keys(roots[pass]).sort(),["ordinary","reviewed"]);
		for(const v of Object.values(roots[pass]))assert.match(v,/^[0-9a-f]{64}$/u);
		assert.equal(deployments[pass].length,4);assert.deepEqual(deployments[pass].map(hash),trials[pass]);
	}
	assert.equal(new Set(passes.flatMap(p=>Object.values(roots[p]))).size,4);assert.equal(installs.length,4);
	for(const [i,row] of rows.entries())
	{
		const selected=deployments.first[i].buildTree.selected;
		for(const set of [deployments.first,deployments.second,installs])
		{
			checkValueTrial(set[i],row,suite,selected);
			if(spec.checkControls)await spec.checkControls(row,set[i]);
		}
	}
	const ids=await spec.positions(rows);assert.deepEqual(ids,old.positions);assert.deepEqual(ids,r.positions);return ids;
}

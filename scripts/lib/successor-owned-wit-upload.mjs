/** @file Reconcile each uploaded ownership SDK with its original producer events, route and consumer executions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {inspectOwnedWit,ownedProduct,ownedRoutes,ownedTestSha,ownedWitDeploymentPositions,witOwnedReference} from "./successor-wit-owned.mjs";

const hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),hash=v=>sha256(canonicalJson(v));
/** Select the named first-attempt producer. Never substitute an upload from a retry. */
export const ownedWitLane={
	artifactProduct: ownedProduct
	, only: "owned-wit-sdk"
	, artifactPrefix: ""
	, tag: "unified-owned-wit"
	, workflow: "successor-owned-wit.yml"
	, title: "Stock Wasmtime ownership callers on both author routes"
	, setup: ["Check out verifier and frozen ownership identities","Check out the immutable product","Verify the original fixture and install pinned Lean and Wasmtime tools"]
	, execution: "Build the four ownership SDKs twice and exercise both stock consumers"
	, uploadStep: "Retain ownership observations and verified package handoffs"
	, requireSuccess: true
	, maxMiB: 300
};
/**
 * Inspect the authenticated upload offline; never execute anything from it.
 *
 * @param root - Extracted authenticated ZIP.
 * @param events - Original hosted job log lines without timestamps.
 * @param verifier - Exact tagged verifier commit.
 * @param read - Reader for project files at the pinned product revision.
 */
export async function replayOwnedWitUpload(root,events,verifier,read)
{
	const bytes=await readFile(join(root,"comparison.json")),c=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(c));
	assert.deepEqual([c.product,c.verifier,c.test],[ownedProduct,verifier,ownedTestSha]);
	assert.deepEqual(c.rows.map(r=>r.path),ownedRoutes);assert.equal(c.roots.length,8);assert.equal(new Set(c.roots).size,8);c.roots.forEach(hex);
	const refs=await witOwnedReference(),inventory=["comparison.json"],order=[],taps={},reports={},trials={};
	const pairs=["first","second"].flatMap(pass=>ownedRoutes.map(route=>[pass,route]));
	assert.deepEqual(c.trials.map(v=>[v.pass,v.route]),pairs);
	for(const [i,[pass,route]] of pairs.entries())
	{
		const key=join(pass,route),dir=join(root,key),first=join(root,"first",route),idx=ownedRoutes.indexOf(route);
		const {row,providers}=await inspectOwnedWit(dir,refs[idx],read,first);assert.deepEqual(row,c.rows[idx]);assert.equal(row.glibc,"2.38");
		const {trial}=c.trials[i];checkValueTrial(trial,row,"owned-wit",providers);
		taps[key]=sha256(await readFile(join(dir,"run.tap")));reports[key]=sha256(await readFile(join(dir,"report.json")));trials[key]=hash(trial);
		inventory.push(join(key,"run.tap"),join(key,"report.json"));
		for(const f of ["handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])
		{
			inventory.push(join(key,f));if(pass==="second")assert.deepEqual(await readFile(join(dir,f)),await readFile(join(first,f)));
		}
		if(pass==="first")inventory.push(join(key,"handoff",row.archive.path));
		order.push("Owned WIT "+pass+" "+route+" started "+c.roots[i],"Owned WIT "+pass+" "+route+" verified "+hash({row,trial}));
	}
	const comparison=sha256(bytes);order.push("Owned WIT paired "+comparison);
	assert.deepEqual(events.filter(e=>/^Owned WIT (?:first |second |paired )/u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {product: c.product,verifier,test: c.test,roots: c.roots,rows: c.rows,comparison,taps,reports,trials,positions: await ownedWitDeploymentPositions(c.rows)};
}

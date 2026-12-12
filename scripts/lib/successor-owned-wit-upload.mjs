/** @file Reconcile each uploaded ownership SDK with its original producer events, route and consumer executions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {managedOwnedSelections} from "./candidate-managed-owned-pass.mjs";
import {managedOwnerRoots} from "./repaired-managed-owner-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {inspectOwnedWit,ownedProduct,ownedRoutes,ownedTestSha,ownedWitDeploymentPositions,witOwnedReference} from "./successor-wit-owned.mjs";

const hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),hash=v=>sha256(canonicalJson(v));
export const ownedWitOrigin={verifier: "765448def415db369b1666ecc7c3edbfd958adb1",run: 48893306868,job: 150365248382};
export const repairedOwnedWitOrigin={verifier: "427853230090dccd5a0d723369066df33b9edd51",run: 49020360161,job: 150780266718,artifactProduct: workshopPackageProduct,tag: "repaired-owned-wit"};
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
 * @param repair - Require the repaired product and its original cache-off build captures.
 */
export async function replayOwnedWitUpload(root,events,verifier,read,repair=false)
{
	const bytes=await readFile(join(root,"comparison.json")),c=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(c));
	assert.deepEqual([c.product,c.verifier,c.test],[repair?workshopPackageProduct:ownedProduct,verifier,ownedTestSha]);
	if(repair)
	{
		assert.equal(verifier,repairedOwnedWitOrigin.verifier);assert.deepEqual(c.inputs,await managedOwnedSelections("wit",read));
		assert.equal(hash(c.inputs),"9541dca17a28c3fb3a54518c9c2705e332d604b1b348a4922ccd91a2f8f7006c");
		const cases=c.rows.map(r=>({route: r.path,tree: r.source,receipt: r.receipt}));
		managedOwnerRoots("wit",[cases,cases],[c.captures.first,c.captures.second]);
	}
	assert.deepEqual(c.rows.map(r=>r.path),ownedRoutes);assert.equal(c.roots.length,8);assert.equal(new Set(c.roots).size,8);c.roots.forEach(hex);
	const refs=await witOwnedReference(),inventory=["comparison.json"],order=[],taps={},reports={},libraries={};
	const pairs=["first","second"].flatMap(pass=>ownedRoutes.map(route=>[pass,route]));
	assert.deepEqual(c.trials.map(v=>[v.pass,v.route]),pairs);
	for(const [i,[pass,route]] of pairs.entries())
	{
		const key=join(pass,route),dir=join(root,key),first=join(root,"first",route),idx=ownedRoutes.indexOf(route);
		const {row,providers}=await inspectOwnedWit(dir,refs[idx],read,first);assert.deepEqual(row,c.rows[idx]);assert.equal(row.glibc,"2.38");
		const {trial}=c.trials[i];checkValueTrial(trial,row,"owned-wit",providers);
		taps[key]=sha256(await readFile(join(dir,"run.tap")));reports[key]=sha256(await readFile(join(dir,"report.json")));
		if(pass==="first")libraries[route]=providers;else assert.deepEqual(providers,libraries[route]);
		inventory.push(join(key,"run.tap"),join(key,"report.json"));
		for(const f of ["handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])
		{
			inventory.push(join(key,f));if(pass==="second")assert.deepEqual(await readFile(join(dir,f)),await readFile(join(first,f)));
		}
		if(pass==="first")inventory.push(join(key,"handoff",row.archive.path));
		const prefix="Owned WIT "+pass+" "+route;order.push(prefix+" started "+c.roots[i]);
		if(repair)
		{
			const b=c.captures[pass][row.source];assert.deepEqual([b.binding,b.tree],[row.binding,c.inputs[route].tree]);
			order.push(prefix+" observed cache-off build "+hash(b));
		}
		order.push(prefix+" verified "+hash({row,trial}));
	}
	const comparison=sha256(bytes);order.push("Owned WIT paired "+comparison);
	assert.deepEqual(events.filter(e=>/^Owned WIT (?:first |second |paired )/u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...c,comparison,taps,reports,libraries,positions: await ownedWitDeploymentPositions(c.rows)};
}

/**
 * Derive the release checklist entries from the sealed comparison and both full deployment traces.
 *
 * @param r - Replayed original hosted upload and provenance.
 * @param repair - Require the repaired release and its separately captured build inputs.
 */
export async function verifiedOwnedWitPositions(r,repair=false)
{
	const {product,verifier,test,roots,rows,trials,hosted}=r,origin=repair?repairedOwnedWitOrigin:ownedWitOrigin;
	assert.deepEqual([r.scope,product,verifier,test,hosted.run,hosted.job,hosted.attempt],[(repair?"repaired":"successor")+"-stock-owned-wit",repair?workshopPackageProduct:ownedProduct,origin.verifier,ownedTestSha,origin.run,origin.job,1]);
	assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);hex(hosted.log);assert.ok(hosted.bytes>0&&hosted.bytes<=ownedWitLane.maxMiB*1024**2);
	const obs={product,verifier,test,roots,rows,trials};
	if(repair)
	{
		const {inputs,captures}=r;assert.equal(hash(inputs),"9541dca17a28c3fb3a54518c9c2705e332d604b1b348a4922ccd91a2f8f7006c");
		const cases=rows.map(row=>({route: row.path,tree: row.source,receipt: row.receipt}));
		managedOwnerRoots("wit",[cases,cases],[captures.first,captures.second]);
		for(const row of rows)for(const pass of ["first","second"])assert.deepEqual([inputs[row.path].tree,captures[pass][row.source].binding],[row.source,row.binding]);
		Object.assign(obs,{inputs,captures});
	}
	assert.equal(hash(obs),r.comparison);assert.equal(roots.length,8);assert.equal(new Set(roots).size,8);roots.forEach(hex);
	const pairs=["first","second"].flatMap(pass=>ownedRoutes.map(route=>[pass,route]));
	assert.deepEqual(trials.map(v=>[v.pass,v.route]),pairs);
	for(const {pass,route,trial} of trials)
	{
		const key=join(pass,route),row=rows[ownedRoutes.indexOf(route)];assert.equal(row.glibc,"2.38");
		hex(r.taps[key]);hex(r.reports[key]);checkValueTrial(trial,row,"owned-wit",r.libraries[route]);
	}
	const ids=await ownedWitDeploymentPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

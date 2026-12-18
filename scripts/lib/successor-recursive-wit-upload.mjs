/** @file Bind the recursive Wasmtime deployment to the original job, two clean builds and actual API sites. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {checkRecursiveWitBuilds} from "./repaired-recursive-wit-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkRecursiveWitStages,inspectRecursiveWitBuild,recursiveWitHarness,recursiveWitOverlay,recursiveWitProduct,recursiveWitReference,recursiveWitTest} from "./successor-wit-recursive-sdk.mjs";

export const recursiveWitOrigin={verifier: "f6a357e1d7464c0dc756d710866625f991f4c81e",run: 48895088338,job: 150371383116};
export const repairedRecursiveWitOrigin={verifier: "e7d1a76f3d12e4939329a6af5c8b568a037bf5ac",run: 49031120733,job: 150815101998};
export const recursiveWitLane={
	...recursiveWitOrigin
	, only: "recursive-wit-sdk"
	, artifactPrefix: ""
	, artifactProduct: recursiveWitProduct
	, tag: "unified-recursive-wit"
	, workflow: "successor-owned-wit.yml"
	, title: "Stock Wasmtime recursive callers on both author routes"
	, setup: ["Check out verifier and frozen ownership identities","Check out the exact recursive deployment harness","Check out the immutable product","Verify the original fixture and install pinned Lean and Wasmtime tools"]
	, execution: "Build recursive SDKs twice and execute the original stock callers"
	, uploadStep: "Retain recursive deployments and verified package handoffs"
	, requireSuccess: true
	, maxMiB: 200
};
export const repairedRecursiveWitLane={...recursiveWitLane,...repairedRecursiveWitOrigin,artifactProduct: workshopPackageProduct,tag: "repaired-recursive-wit"};
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),routes=["ordinary-source","reviewed-ir"];
/**
 * Count only the exercised signatures: no field is implied by a recursive argument.
 *
 * @param rows - Independently replayed observations bound to both packages.
 */
export async function recursiveWitPositions(rows)
{
	const ref=await recursiveWitReference(),ids=[];assert.deepEqual(rows.map(v=>v.path),routes);
	assert.equal(new Set(rows.map(v=>v.archive.sha256)).size,2);assert.equal(new Set(rows.map(v=>v.receipt)).size,2);assert.equal(rows[0].runtime,rows[1].runtime);
	for(const [i,r] of rows.entries())
	{
		const old=ref[i];for(const k of ["tree","source","contract","programs","values","typed","documentation","faults"])assert.deepEqual(r[k],old[k],k);
		for(const h of [r.receipt,r.archive.sha256,r.binding,r.model,r.manifest,r.runtime,r.component])hex(h);
		const methods=Object.keys(old.programs).sort(),files=Object.keys(r.libraries);
		assert.equal(files.length,6);assert.equal(files.filter(k=>/^lib\/libcomponent_[0-9a-f]{20}\.so$/u.test(k)).length,1);
		for(const lib of ["structured","structured_wasmtime","wasmtime","lean_bridge_native","leanshared"])assert.ok(files.includes("lib/lib"+lib+".so"));
		for(const l of Object.values(r.libraries))hex(l.sha256);
		assert.deepEqual(Object.keys(r.probes).sort(),[...methods,"boundary.so"].sort());
		for(const [name,p] of Object.entries(r.probes))
		{hex(p.executableSha256);assert.equal(p.sourceSha256,r.programs[name==="boundary.so"?"boundary":name]);}
		checkRecursiveWitStages(r.stages,r.libraries,methods,{typed: old.typed,values: old.values,documentation: old.documentation});
		for(const [shape,sites] of [["recursive",r.contract.recursive],["alias",["callback-parameter","callback-result"]]])
			for(const site of sites)ids.push(["wit-wasi",shape,r.path,site].join("/"));
	}
	assert.equal(new Set(ids).size,12);return ids.sort();
}
/**
 * Reconstruct the contents and compare them with the immutable workflow event sequence.
 *
 * @param root - Downloaded, digest-checked ZIP extraction.
 * @param events - Original first-attempt job log events.
 * @param read - Read a Git blob at the specified immutable commit.
 * @param repair - Use the repaired producer and verification records instead of the original control.
 */
export async function replayRecursiveWitUpload(root,events,read,repair=false)
{
	const bytes=await readFile(join(root,"comparison.json")),c=JSON.parse(bytes),inventory=["comparison.json"],order=[],taps={},reports={};
	const lane=repair?repairedRecursiveWitLane:recursiveWitLane;
	assert.equal(bytes.toString(),canonicalJson(c));assert.deepEqual([c.product,c.harness,c.verifier,c.test],[lane.artifactProduct,recursiveWitHarness,lane.verifier,sha256(read(lane.artifactProduct,recursiveWitTest))]);
	if(repair)checkRecursiveWitBuilds(c.captures,c.rows);else assert.ok(!Object.hasOwn(c,"captures"));
	assert.deepEqual(c.hashes,Object.fromEntries(recursiveWitOverlay.map(p=>[p,sha256(read(recursiveWitHarness,p))])));
	assert.equal(c.roots.length,2);assert.equal(new Set(c.roots).size,2);c.roots.forEach(hex);
	for(const [idx,pass] of ["first","second"].entries())
	{
		const folder=join(root,pass),rows=await inspectRecursiveWitBuild(folder,join(root,"first"));assert.deepEqual(rows,c.rows);
		taps[pass]=sha256(await readFile(join(folder,"run.tap")));reports[pass]=sha256(await readFile(join(folder,"report.json")));
		inventory.push(join(pass,"run.tap"),join(pass,"report.json"));
		for(const r of rows)
		{
			const dir=join(pass,r.path);inventory.push(join(dir,"model.json"),join(dir,"lean-bridge.exports.json"));
			if(r.path==="reviewed-ir")inventory.push(join(dir,"reviewed.binding-ir.json"));
			for(const f of ["handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])
			{
				inventory.push(join(dir,f));
				if(pass==="second")assert.deepEqual(await readFile(join(root,dir,f)),await readFile(join(root,"first",r.path,f)));
			}
			if(pass==="first")inventory.push(join(dir,"handoff",r.archive.path));
		}
		order.push("Recursive WIT "+pass+" started "+c.roots[idx]);
		if(repair)order.push("Recursive WIT "+pass+" calls "+hash(c.captures[idx].builds));
		order.push("Recursive WIT "+pass+" verified "+hash(rows));
	}
	const comparison=sha256(bytes);order.push("Recursive WIT paired "+comparison);
	assert.deepEqual(events.filter(e=>/^Recursive WIT (first |second |paired )/u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...c,comparison,reports,taps,positions: await recursiveWitPositions(c.rows)};
}
/**
 * Verify the saved comparison again before publishing coverage.
 *
 * @param r - Sealed hosted source and deployed behavior.
 */
export async function verifiedRecursiveWitPositions(r)
{
	const {scope,product,harness,verifier,test,hashes,roots,rows,hosted}=r;
	assert.deepEqual([scope,product,harness,verifier,hosted.attempt,hosted.run,hosted.job],["successor-stock-recursive-wit",recursiveWitProduct,recursiveWitHarness,recursiveWitOrigin.verifier,1,recursiveWitOrigin.run,recursiveWitOrigin.job]);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);assert.ok(hosted.bytes>0&&hosted.bytes<=recursiveWitLane.maxMiB*1024**2);
	assert.equal(hash({product,harness,verifier,test,hashes,roots,rows}),r.comparison);assert.equal(roots.length,2);assert.equal(new Set(roots).size,2);roots.forEach(hex);
	assert.deepEqual(Object.keys(hashes).sort(),recursiveWitOverlay.toSorted());Object.values(hashes).forEach(hex);hex(test);
	for(const pass of ["first","second"])
	{hex(r.taps[pass]);hex(r.reports[pass]);}
	const ids=await recursiveWitPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

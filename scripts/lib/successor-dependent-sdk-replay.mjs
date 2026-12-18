/** @file Reconstruct direct dependent calls from original uploaded packages, compiler records and hosted job events. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkLiveDeployment,inspectLiveRoute,liveCallers,liveHarness,liveProduct,liveSdkTrees,liveTest} from "./successor-dependent-sdks.mjs";
import {defaultsLane} from "./successor-native-defaults-upload.mjs";

export const liveSdkLane={
	...defaultsLane
	, verifier: "ad49358828523a893e8c8f3eae3bf7cd462c8279"
	, run: 48906829736,job: 150411810203
	, only: "native-dependent",tag: "unified-dependent"
	, title: "Dependent Fin in C, C++ and Wasmtime"
	, execution: "Build both author routes twice and exercise the installed consumers after relocation"
};

const routes=Object.keys(liveSdkTrees),hosts=Object.keys(liveCallers),hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Require six distinct installed packages, eight private build/consumer roots and a live-bound check on each.
 *
 * @param rows - Authenticated SDK observations for two routes.
 */
export function liveSdkPositions(rows)
{
	assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,6);
	const ids=[],roots=[];
	for(const route of routes)
	{
		const rr=rows.filter(r=>r.route===route);assert.deepEqual(rr.map(r=>r.profile).sort(),hosts);
		for(const k of ["tree","receipt","model","binding","report"])assert.equal(new Set(rr.map(r=>r[k])).size,1,k);
		for(const r of rr)
		{
			assert.equal(r.tree,liveSdkTrees[route]);assert.equal(r.archive.path,"archives/dependentfin-1.0.0-"+r.profile+".tar.gz");
			assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const h of [r.model,r.binding,r.receipt,r.report,r.archive.sha256,r.manifest,r.runtime])hex(h);
			assert.equal(r.roots.length,2);assert.deepEqual(r.roots,rr[0].roots);
			checkLiveDeployment(r);ids.push([r.profile,"dependent",route==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/"));
		}
		for(const r of rr[0].roots)
		{assert.deepEqual(Object.keys(r).sort(),["author","consumer"]);Object.values(r).forEach(hex);roots.push(r.author,r.consumer);}
	}
	assert.equal(new Set(roots).size,8);assert.equal(new Set(rows.map(r=>r.receipt)).size,2);return ids.sort();
}
/**
 * Derive the hosted comparison from the original two-route upload without executing untrusted binaries.
 *
 * @param root - Original digest-checked and bounded extraction.
 * @param events - Ordered hosted log lines.
 * @param verifier - Pinned job revision.
 * @param read - Git blob reader.
 */
export async function replayLiveSdks(root,events,verifier,read)
{
	const raw=await readFile(join(root,"comparison.json")),rows=[],order=[],taps={};
	assert.equal(sha256(read(liveHarness,"tests/managed-dependent-fin.test.mjs")),liveTest);
	for(const h of hosts)assert.equal(sha256(read(liveProduct,"tests/fixtures/dependent-fin-consumers/"+h+"."+(h==="cpp"?"cpp":"c"))),liveCallers[h]);
	assert.deepEqual((await readdir(root)).sort(),["comparison.json",...routes.flatMap(r=>[r,r+".tap"])]);
	for(const route of routes)
	{
		const folder=join(root,route),observed=await inspectLiveRoute(folder,route);
		rows.push(...observed);taps[route]=sha256(await readFile(folder+".tap"));
		order.push("Dependent SDK "+route+" started "+liveTest,"Dependent SDK "+route+" verified "+hash(observed));
	}
	const c={product: liveProduct,harness: liveHarness,verifier,test: liveTest,taps,rows};assert.equal(raw.toString(),canonicalJson(c));
	const comparison=sha256(raw);order.push("Dependent SDK paired "+comparison);
	assert.deepEqual(events.filter(s=>/^Dependent SDK (?:ordinary |reviewed |paired )/u.test(s)),order);
	return {...c,comparison,positions: liveSdkPositions(rows)};
}
/**
 * Recheck a saved replay against the lane identity before granting any installed cell.
 *
 * @param r - Durable receipt.
 */
export function verifiedLiveSdkPositions(r)
{
	const {hosted,product,harness,verifier,test,taps,rows}=r,lane=liveSdkLane;
	assert.deepEqual([r.scope,product,harness,verifier,test,hosted.run,hosted.job,hosted.attempt],["successor-installed-dependent-sdks",liveProduct,liveHarness,lane.verifier,liveTest,lane.run,lane.job,1]);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);
	assert.deepEqual(Object.keys(taps).sort(),routes);Object.values(taps).forEach(hex);
	assert.equal(hash({product,harness,verifier,test,taps,rows}),r.comparison);const ids=liveSdkPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

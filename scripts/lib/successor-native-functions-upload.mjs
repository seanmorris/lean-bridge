/** @file Attribute compiled application callbacks and Ticket exchanges to these six specific installed SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {leasedClosureFieldReviewedIr} from "../../tests/helpers/owned-aggregate-fixture.mjs";
import {managedExchangeContract} from "./candidate-exchange-placements.mjs";
import {checkFunctionsDeployment,functionsHarness,functionsHosts,functionsProduct,functionsRoutes,functionsTest,functionsTrees,inspectNativeFunctions,nativeFunctionProductInputs} from "./successor-native-functions.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const nativeFunctionsLane={
	verifier: "87afce88b7c29edeebcb4ef82f1b08a93a4706d8"
	, run: 48897154439
	, job: 150378525979
	, only: "native-functions"
	, artifactPrefix: ""
	, artifactProduct: functionsProduct
	, tag: "unified-native-functions"
	, workflow: "successor-owned-wit.yml"
	, title: "Installed C, C++ and Wasmtime application functions"
	, setup: ["Check out verifier and frozen ownership identities","Check out the installed function application harness","Check out the immutable product","Verify the original fixture and install pinned Lean and Wasmtime tools"]
	, execution: "Build six SDKs twice and run their installed application functions"
	, uploadStep: "Retain installed application observations and six prepared SDKs"
	, requireSuccess: true
	, maxMiB: 448
};
const passes=["first","second"],hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),hash=v=>sha256(canonicalJson(v));
/**
 * Select the repaired verifier tag and its single product checkout; an original run is not interchangeable.
 *
 * @param run - Hosted workflow run.
 * @param job - Sole first-attempt job.
 */
export function repairedNativeFunctionsLane(run,job)
{
	assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {...nativeFunctionsLane,run,job,verifier: "8d09231fd980a17fdbf0fec5ece3f8b052ec7c55",artifactProduct: workshopPackageProduct,tag: "repaired-native-functions",setup: nativeFunctionsLane.setup.filter(s=>s!=="Check out the installed function application harness")};
}
/**
 * Consume the actual callback signature, not the incidental generated wrappers in the same package.
 *
 * @param rows - Independently replayed releases.
 */
export function nativeFunctionPositions(rows)
{
	const expected=managedExchangeContract(leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true})),ids=[];
	assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,6);
	for(const route of functionsRoutes)
	{
		const rr=rows.filter(r=>r.route===route),author=route==="ordinary"?"ordinary-source":"reviewed-ir";
		assert.deepEqual(rr.map(r=>r.host).sort(),functionsHosts);
		for(const k of ["model","binding","receipt","tree"])assert.equal(new Set(rr.map(r=>r[k])).size,1,k);
		for(const r of rr)
		{
			assert.equal(r.tree,functionsTrees[route]);assert.deepEqual(r.contract,expected);
			for(const v of [r.archive.sha256,r.manifest,r.runtime,r.receipt,r.model,r.binding])hex(v);
			assert.equal(r.archive.path,"archives/tariff-quotes-1.0.0-"+r.host+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const placement of [...r.contract.application.placements,"resource/callback-parameter","resource/callback-result"])
			{
				const [shape,position]=placement.split("/");ids.push([r.host,shape,author,position].join("/"));
			}
		}
	}
	assert.equal(new Set(rows.map(r=>r.receipt)).size,2);
	for(const host of functionsHosts)assert.equal(new Set(rows.filter(r=>r.host===host).map(r=>r.runtime)).size,1);
	assert.equal(new Set(ids).size,30);return ids.sort();
}
/**
 * Match closed upload contents, both independent producer roots per pass and their original log events.
 *
 * @param root - Digest-verified original Actions ZIP extraction.
 * @param events - Log of the original successful job, in order.
 * @param read - Read pinned original Git inputs.
 * @param [lane] - Original or repaired producer job whose uploads and runner log were authenticated.
 */
export async function replayNativeFunctions(root,events,read,lane=nativeFunctionsLane)
{
	const bytes=await readFile(join(root,"comparison.json")),c=JSON.parse(bytes),repair=lane.tag==="repaired-native-functions",product=lane.artifactProduct,harness=repair?workshopPackageProduct:functionsHarness;
	if(repair)assert.deepEqual(lane,repairedNativeFunctionsLane(lane.run,lane.job));else assert.deepEqual(lane,nativeFunctionsLane);
	assert.equal(bytes.toString(),canonicalJson(c));assert.deepEqual([c.product,c.harness,c.verifier,c.test],[product,harness,lane.verifier,sha256(read(harness,functionsTest))]);
	assert.deepEqual(c.inputs,repair?nativeFunctionProductInputs:undefined);
	const inventory=["comparison.json"],order=[],taps={},observations={};
	for(const pass of passes)
	{
		const dir=join(root,pass),rows=await inspectNativeFunctions(dir,p=>read(product,p),join(root,"first"));
		assert.deepEqual(rows,c.rows.map((r,i)=>({...r,report: c.reports[pass][i]})));
		observations[pass]=await Promise.all(rows.map(r=>readFile(join(dir,"reports",r.route+"."+r.host+".json"),"utf8").then(JSON.parse)));
		assert.deepEqual(observations[pass].map(hash),c.reports[pass]);
		taps[pass]=sha256(await readFile(join(dir,"run.tap")));inventory.push(join(pass,"run.tap"),join(pass,"reports/pair.json"));
		for(const route of functionsRoutes)
		{
			const author=join(pass,"author",route),set=join(pass,"sets",route);
			for(const f of ["model.json","lean-bridge.exports.json",...route==="reviewed"?["api.binding-ir.json"]:[]])inventory.push(join(author,f));
			for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])
			{
				inventory.push(join(set,f));if(pass==="second")assert.deepEqual(await readFile(join(root,set,f)),await readFile(join(root,"first","sets",route,f)));
			}
			for(const r of rows.filter(r=>r.route===route))
			{
				inventory.push(join(pass,"reports",route+"."+r.host+".json"));if(pass==="first")inventory.push(join(set,r.archive.path));
			}
			order.push("Native functions "+pass+" "+route+" started "+c.roots[pass][route]);
		}
		order.push("Native functions "+pass+" verified "+hash(rows));
	}
	const comparison=sha256(bytes);order.push("Native functions paired "+comparison);
	assert.deepEqual(events.filter(l=>/^Native functions (first |second |paired )/u.test(l)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());return {...c,taps,comparison,observations,positions: nativeFunctionPositions(c.rows)};
}
/**
 * Recheck the exact original run identity, sealed comparison and only the five measured sites for each SDK.
 *
 * @param r - Saved result of original archive replay.
 * @param [repair] - Check the repaired release separately.
 */
export function verifiedNativeFunctionPositions(r,repair=false)
{
	const {product,harness,verifier,test,roots,rows,reports,hosted}=r,lane=repair?repairedNativeFunctionsLane(hosted.run,hosted.job):nativeFunctionsLane;
	assert.deepEqual([r.scope,product,harness,verifier,hosted.run,hosted.job,hosted.attempt],[(repair?"repaired":"successor")+"-installed-native-functions",lane.artifactProduct,repair?workshopPackageProduct:functionsHarness,lane.verifier,lane.run,lane.job,1]);
	assert.deepEqual(r.inputs,repair?nativeFunctionProductInputs:undefined);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);hex(test);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(hash({product,harness,verifier,test,roots,rows,reports,...repair?{inputs: r.inputs}:{}}),r.comparison);
	for(const obj of [r.taps,roots,reports,r.observations])assert.deepEqual(Object.keys(obj).sort(),passes);
	for(const pass of passes)
	{
		hex(r.taps[pass]);assert.equal(reports[pass].length,6);reports[pass].forEach(hex);
		assert.deepEqual(Object.keys(roots[pass]).sort(),functionsRoutes);Object.values(roots[pass]).forEach(hex);
		assert.deepEqual(r.observations[pass].map(hash),reports[pass]);
		for(const [i,obs] of r.observations[pass].entries())
		{
			const row=rows[i],providers=r.observations.first[i].deployment.stages.installed.pkgConfig.providers;
			const files=Object.fromEntries(Object.entries(providers).map(([name,lib])=>["lib/"+name,{sha256: lib.sha256}]));
			assert.deepEqual([obs.route,obs.target,obs.archive,obs.receiptSha256,obs.bindingIrSha256,obs.runtimeIdentity],[row.route,row.host,row.archive,row.receipt,row.binding,row.runtime]);
			checkFunctionsDeployment(obs,{files});
		}
	}
	assert.equal(new Set(passes.flatMap(p=>Object.values(roots[p]))).size,4);
	const ids=nativeFunctionPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

/** @file Replay optional-argument and proof-erasure SDKs from their own original C, C++ and Wasmtime uploads. */
import assert from "node:assert/strict";
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {optionalParameterMatrixCases} from "../../tests/helpers/optional-parameter-matrix.mjs";
import {checkDefaultsMove,defaultsProduct,defaultsHarness,defaultsProfiles,defaultsSources,defaultsTrees,inspectDefaultsRoute} from "./successor-native-defaults.mjs";
import {inspectProofRoute,proofHarness,proofPositions} from "./successor-proof-sdks.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const defaultsLane={
	verifier: "910c1e040b446928698f42ed12bc2635c80ebe59"
	, run: 48902784910
	, job: 150397823618
	, only: "native-defaults"
	, artifactPrefix: ""
	, artifactProduct: defaultsProduct
	, tag: "unified-defaults"
	, workflow: "successor-signature-installs.yml"
	, title: "Optional arguments in C, C++ and Wasmtime"
	, setup: ["Check out verifier","Check out maintained consumer harness","Check out immutable product","Check pinned authors and install toolchains"]
	, execution: "Build twice and exercise all four installations after relocation"
	, uploadStep: "Retain original SDKs and compiler and consumer records"
	, requireSuccess: true
	, maxMiB: 448
};
const testsPin={native: "dfdad8a0ee5e743cd4997d332db166f62232b52ccad49f4542105905ec1ecc96",wit: "5bc03c0530803df049f9156cfc89b19126682c55653fe88198941a812a8de7c9"};
export const defaultsUploadSpec={lane: defaultsLane,harness: defaultsHarness,family: "optional-parameter",label: "Defaults",scope: "successor-installed-native-defaults",testsPin,inspect: inspectDefaultsRoute,positions: defaultsPositions};
export const proofSdkUploadSpec={
	lane: {...defaultsLane,verifier: "ad49358828523a893e8c8f3eae3bf7cd462c8279",run: 48906827227,job: 150411802086,only: "native-proof-sdk",tag: "unified-proof-sdk",title: "Proof erasure in C, C++ and Wasmtime",execution: "Build both author routes twice and exercise the installed consumers after relocation"}
	, harness: proofHarness
	, family: "direct-proof-erasure"
	, label: "Proof SDK"
	, scope: "successor-stock-proof-erasure"
	, testsPin: {native: "7fa6661e42337c1b154ed7aefed556da559fabbb24bc94a777af0bf19f33e043",wit: "37fef780769276f4f84d9405cc710bb41ca83efc651eb70fa5aaa73c8c279ffe"}
	, inspect: inspectProofRoute,positions: proofPositions
};
const routes=["ordinary","reviewed"],kinds=["native","wit"],hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Credit only the six original installed signatures, with their public callers and actual provider paths.
 *
 * @param rows - Independently replayed package observations.
 * @param product - Immutable product revision that supplied this package set.
 */
export function defaultsPositions(rows,product=defaultsProduct)
{
	assert.ok([defaultsProduct,workshopPackageProduct].includes(product));
	assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,6);
	const ids=[];
	for(const kind of kinds)for(const route of routes)
	{
		const profiles=defaultsProfiles(kind),rr=rows.filter(r=>r.route===route&&profiles.includes(r.profile));
		assert.deepEqual(rr.map(r=>r.profile).sort(),profiles);
		for(const key of ["model","binding","receipt","report"])assert.equal(new Set(rr.map(r=>r[key])).size,1,key);
		for(const r of rr)
		{
			const wit=kind==="wit",stem=(wit?"optionalparameters":"defaults")+"-1.0.0-"+r.profile;
			assert.deepEqual([r.tree,r.caller,r.stem,r.archive.path],[defaultsTrees[kind][route],defaultsSources[r.profile],stem,"archives/"+stem+".tar.gz"]);
			assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const digest of [r.archive.sha256,r.receipt,r.model,r.binding,r.runtime,r.manifest,r.header,r.report])hex(digest);
			assert.deepEqual(r.summary,{lane: kind,route,producerCommit: product,profiles,cases: optionalParameterMatrixCases,...wit?{checks: 23,executions: 2}:{checks: 43,rejections: 4,executions: 4}});
			checkDefaultsMove(r);ids.push([r.profile,"optional-parameter",route==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/"));
		}
	}
	assert.equal(new Set(rows.map(r=>r.receipt)).size,4);
	return ids.sort();
}
/**
 * Reconstruct every retained comparison field using pinned tests, the original reports, SDKs and job log.
 *
 * @param root - Original digest-verified Actions upload.
 * @param events - Ordered messages from its hosted job.
 * @param read - Pinned Git blob reader.
 * @param spec - Trusted lane and its family-specific record checks.
 */
export async function replayDefaultsUpload(root,events,read,spec=defaultsUploadSpec)
{
	const {harness,family,label,lane}=spec;
	const raw=await readFile(join(root,"comparison.json")),tests={},taps={},rows=[],order=[];
	assert.deepEqual((await readdir(root)).sort(),["comparison.json",...kinds]);
	for(const kind of kinds)
	{
		const dir=join(root,kind);assert.deepEqual((await readdir(dir)).sort(),routes.flatMap(r=>[r,r+".tap"]));
		tests[kind]=sha256(read(harness,"tests/"+family+"-"+kind+"-installed.test.mjs"));assert.equal(tests[kind],spec.testsPin[kind]);
		for(const route of routes)
		{
			const at=join(dir,route),observed=await spec.inspect(at,kind,route);
			rows.push(...observed);taps[kind+"/"+route]=sha256(await readFile(at+".tap"));
			order.push(label+" "+kind+" "+route+" started "+tests[kind],label+" "+kind+" "+route+" verified "+hash(observed));
		}
	}
	const c={product: defaultsProduct,harness,verifier: lane.verifier,tests,taps,rows};
	assert.equal(raw.toString(),canonicalJson(c));const comparison=sha256(raw);order.push(label+" paired "+comparison);
	assert.deepEqual(events.filter(l=>l.startsWith(label+" ")&&/^(?:native |wit |paired )/u.test(l.slice(label.length+1))),order);
	return {...c,comparison,positions: spec.positions(rows)};
}
/**
 * Recheck the archived receipt before the coverage ledger accepts any of its IDs.
 *
 * @param r - Saved digest-bound hosted replay.
 * @param spec - Trusted run, test-source digests and allowed positions.
 */
export function verifiedDefaultsPositions(r,spec=defaultsUploadSpec)
{
	const {hosted,product,harness,verifier,tests,taps,rows}=r,{lane}=spec;
	assert.deepEqual([r.scope,product,harness,verifier,hosted.run,hosted.job,hosted.attempt],[spec.scope,defaultsProduct,spec.harness,lane.verifier,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.deepEqual(tests,spec.testsPin);assert.deepEqual(Object.keys(taps).sort(),kinds.flatMap(k=>routes.map(route=>k+"/"+route)));Object.values(taps).forEach(hex);
	assert.equal(hash({product,harness,verifier,tests,taps,rows}),r.comparison);
	const ids=spec.positions(rows);assert.deepEqual(r.positions,ids);return ids;
}

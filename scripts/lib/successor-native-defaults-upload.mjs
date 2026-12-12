/** @file Replay the original C, C++ and Wasmtime optional-argument SDK upload. */
import assert from "node:assert/strict";
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {optionalParameterMatrixCases} from "../../tests/helpers/optional-parameter-matrix.mjs";
import {checkDefaultsMove,defaultsProduct,defaultsHarness,defaultsProfiles,defaultsSources,defaultsTrees,inspectDefaultsRoute} from "./successor-native-defaults.mjs";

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
const routes=["ordinary","reviewed"],kinds=["native","wit"],hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Credit only the six original installed signatures, with their public callers and actual provider paths.
 *
 * @param rows - Independently replayed package observations.
 */
export function defaultsPositions(rows)
{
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
			assert.deepEqual(r.summary,{lane: kind,route,producerCommit: defaultsProduct,profiles,cases: optionalParameterMatrixCases,...wit?{checks: 23,executions: 2}:{checks: 43,rejections: 4,executions: 4}});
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
 */
export async function replayDefaultsUpload(root,events,read)
{
	const raw=await readFile(join(root,"comparison.json")),tests={},taps={},rows=[],order=[];
	assert.deepEqual((await readdir(root)).sort(),["comparison.json",...kinds]);
	for(const kind of kinds)
	{
		const dir=join(root,kind);assert.deepEqual((await readdir(dir)).sort(),routes.flatMap(r=>[r,r+".tap"]));
		tests[kind]=sha256(read(defaultsHarness,"tests/optional-parameter-"+kind+"-installed.test.mjs"));assert.equal(tests[kind],testsPin[kind]);
		for(const route of routes)
		{
			const at=join(dir,route),observed=await inspectDefaultsRoute(at,kind,route);
			rows.push(...observed);taps[kind+"/"+route]=sha256(await readFile(at+".tap"));
			order.push("Defaults "+kind+" "+route+" started "+tests[kind],"Defaults "+kind+" "+route+" verified "+hash(observed));
		}
	}
	const c={product: defaultsProduct,harness: defaultsHarness,verifier: defaultsLane.verifier,tests,taps,rows};
	assert.equal(raw.toString(),canonicalJson(c));const comparison=sha256(raw);order.push("Defaults paired "+comparison);
	assert.deepEqual(events.filter(l=>/^Defaults (?:native |wit |paired )/u.test(l)),order);
	return {...c,comparison,positions: defaultsPositions(rows)};
}
/**
 * Recheck the archived receipt before the coverage ledger accepts any of its IDs.
 *
 * @param r - Saved digest-bound hosted replay.
 */
export function verifiedDefaultsPositions(r)
{
	const {hosted,product,harness,verifier,tests,taps,rows}=r,lane=defaultsLane;
	assert.deepEqual([r.scope,product,harness,verifier,hosted.run,hosted.job,hosted.attempt],["successor-installed-native-defaults",defaultsProduct,defaultsHarness,lane.verifier,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.deepEqual(tests,testsPin);assert.deepEqual(Object.keys(taps).sort(),kinds.flatMap(k=>routes.map(route=>k+"/"+route)));Object.values(taps).forEach(hex);
	assert.equal(hash({product,harness,verifier,tests,taps,rows}),r.comparison);
	const ids=defaultsPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

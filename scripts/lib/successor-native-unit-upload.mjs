/** @file Authenticate the downstream-only Unit replays and link them to the original two-build package receipts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nestedProduct as product} from "./successor-native-nested.mjs";
import {nativeUnitPositions,unitPasses} from "./successor-native-unit.mjs";

export const unitLane={
	run: 48911759916
	, job: 150428649775
	, verifier: "f2e272dcfb5ed629a7293d71413c6b2c6e2a75c0"
	, workflow: "successor-native-unit.yml"
	, tag: "unified-native-unit"
	, title: "Unit callbacks from the original C and C++ SDK archives"
	, only: "native-unit"
	, artifactProduct: product
	, artifactPrefix: ""
	, setup: ["Install downstream C and C++ build tools","Check pinned parent receipts and original clients"]
	, execution: "Install the original archives and run both moved Unit clients"
	, uploadStep: "Retain the downstream observations"
	, requireSuccess: true
	, maxMiB: 2
};
export const unitScope="successor-stock-native-unit-callbacks";
const hash=v=>sha256(canonicalJson(v));
/**
 * Reconcile the eight downstream builds with the ordered log and digest of the entire comparison.
 *
 * @param root - Original digest-verified ZIP contents.
 * @param events - Authenticated hosted job lines.
 */
export async function replayUnitUpload(root,events)
{
	assert.deepEqual(await nativeArtifactPaths(root),["comparison.json"]);const raw=await readFile(join(root,"comparison.json")),data=JSON.parse(raw);
	const {rows,compilers}=data;assert.equal(raw.toString(),canonicalJson({product,verifier: unitLane.verifier,rows,compilers}));
	const positions=await nativeUnitPositions(rows),comparison=sha256(raw);const order=rows.flatMap(({row,trials})=>unitPasses.map(p=>["Unit",row.profile,row.path,p,"verified",hash({row,trial: trials[p]})].join(" ")));
	order.push("Unit paired "+comparison);assert.deepEqual(events.filter(l=>/^Unit (?:c |cpp |paired )/u.test(l)),order);
	return {...data,scope: unitScope,comparison,positions};
}
/**
 * Reject unrelated jobs, general callback tests and incomplete Unit observations.
 *
 * @param r - Durable externally authenticated observation receipt.
 */
export async function verifiedUnitPositions(r)
{
	const {hosted,rows,compilers,verifier}=r;
	assert.deepEqual([r.scope,r.product,verifier,hosted.run,hosted.job,hosted.attempt],[unitScope,product,unitLane.verifier,unitLane.run,unitLane.job,1]);
	assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.log,/^[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=unitLane.maxMiB*1024**2);
	assert.deepEqual(Object.keys(compilers).sort(),["c","cpp"]);for(const [host,compiler] of Object.entries(compilers))
	{assert.equal(compiler.command,"/usr/bin/"+(host==="c"?"cc":"c++"));assert.match(compiler.version,/^\d+\.\d+(?:\.\d+)?$/u);assert.match(compiler.sha256,/^[a-f0-9]{64}$/u);}
	assert.equal(r.comparison,hash({product,verifier,rows,compilers}));const ids=await nativeUnitPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

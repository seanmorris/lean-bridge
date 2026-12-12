/** @file Authenticate the standalone Workshop deployment witness against the independent two-build receipt. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {valuesProduct as product} from "./successor-native-values.mjs";
import {workshopPositions} from "./successor-workshop-evidence.mjs";

export const workshopMoveLane={
	run: 48913678947
	, job: 150435174835
	, verifier: "6a7647493f6d89f83a16d8e44fc76c30f2f3a075"
	, workflow: "successor-workshop-moves.yml",tag: "unified-workshop-moves"
	, title: "Both host packages through both linkers and both link orders"
	, only: "native-workshop-moves",artifactPrefix: "",artifactProduct: product
	, setup: ["Install downstream tools only"]
	, execution: "Run paired source-free deployment trials"
	, uploadStep: "Retain paired deployment observations"
	, requireSuccess: true,maxMiB: 2
};
const scope="two-package-workshop-sdk-deployment",parent="4a0a00c6b3422bdb8283e1ac898e3783939fbb6ef7399038201f67640822617f",hash=v=>sha256(canonicalJson(v));
const positions=async data=>{
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/workshop-build-hosted.json",import.meta.url));assert.equal(sha256(raw),parent);
	const built=JSON.parse(raw);assert.deepEqual(data.origin,built.origin);return workshopPositions(built.build,data);
};
/**
 * Match every paired trial with its log entry, in order.
 *
 * @param root - Original downstream observation ZIP.
 * @param events - Authenticated job output.
 */
export async function replayWorkshopMoves(root,events)
{
	assert.deepEqual(await nativeArtifactPaths(root),["comparison.json"]);const raw=await readFile(join(root,"comparison.json")),data=JSON.parse(raw);
	const {origin,rows,compilers,pairs}=data,verifier=workshopMoveLane.verifier;assert.equal(raw.toString(),canonicalJson({product,verifier,origin,rows,compilers,pairs}));
	const ids=await positions(data),comparison=sha256(raw);const order=pairs.map(p=>["Workshop deployed",p.pass,p.host,p.route,p.order.join(","),hash(p)].join(" "));
	order.push("Workshop paired "+comparison);assert.deepEqual(events.filter(l=>/^Workshop (?:deployed|paired) /u.test(l)),order);
	return {scope,parent,product,data,comparison,positions: ids};
}
/**
 * Check provenance and all paths, initializers, actual link order and behavior before counting cells.
 *
 * @param r - Durable downstream receipt.
 */
export async function verifiedWorkshopPositions(r)
{
	const {data,hosted}=r,lane=workshopMoveLane;
	assert.deepEqual([r.scope,r.parent,r.product,data.product,data.verifier,hosted.run,hosted.job,hosted.attempt],[scope,parent,product,product,lane.verifier,lane.run,lane.job,1]);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.match(hosted.log,/^[0-9a-f]{64}$/u);assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.equal(hash(data),r.comparison);const ids=await positions(data);assert.deepEqual(ids,r.positions);return ids;
}

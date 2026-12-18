/** @file Verify the original downstream run separately from the job that produced the six SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {functionsProduct as product} from "./successor-native-functions.mjs";
import {tariffParent,tariffOrigin,tariffFieldPositions,tariffHash} from "./successor-tariff-fields.mjs";

export const tariffLane={
	verifier: "d9963e023155bebda454cb4b69661aa2064cb155"
	, run: 48918286488
	, job: 150450737994
	, only: "native-tariff-fields",artifactProduct: product,artifactPrefix: ""
	, tag: "unified-tariff-fields"
	, workflow: "successor-tariff-fields.yml"
	, title: "Public Tariff closure and record callers"
	, setup: ["Check downstream tools and install verifier dependencies"]
	, execution: "Exercise each original SDK through both installed interfaces"
	, uploadStep: "Retain Tariff downstream observations"
	, requireSuccess: true
	, maxMiB: 2
};
const scope="successor-installed-tariff-fields",lane=tariffLane;
/**
 * Require all twelve original terminal observations in log order.
 *
 * @param root - Digest-verified hosted archive.
 * @param events - Authenticated job log lines.
 */
export async function replayTariffUpload(root,events)
{
	assert.deepEqual(await nativeArtifactPaths(root),["comparison.json"]);
	const raw=await readFile(join(root,"comparison.json")),data=JSON.parse(raw);
	const {verifier,parent,origin,trials}=data;
	assert.equal(raw.toString(),canonicalJson({product,verifier,parent,origin,trials}));assert.equal(verifier,lane.verifier);
	const positions=await tariffFieldPositions(data,await tariffOrigin()),comparison=sha256(raw);
	const lines=trials.map(t=>["Tariff deployed",t.pass,t.host,t.route,tariffHash(t)].join(" "));lines.push("Tariff paired "+comparison);
	assert.deepEqual(events.filter(l=>/^Tariff (?:deployed|paired) /u.test(l)),lines);
	return {scope,parent,product,data,comparison,positions};
}
/**
 * Revalidate the typed calls and exact archives, caller hashes and dynamic library selections before granting credit.
 *
 * @param r - Original receipt retained locally for offline replay.
 */
export async function verifiedTariffPositions(r)
{
	const {data,hosted}=r;assert.deepEqual([r.scope,r.parent,r.product,data.verifier,hosted.run,hosted.job,hosted.attempt],
		[scope,tariffParent,product,lane.verifier,lane.run,lane.job,1]);
	assert.match(hosted.log,/^[a-f0-9]{64}$/u);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(tariffHash(data),r.comparison);const ids=await tariffFieldPositions(data,await tariffOrigin());
	assert.deepEqual(ids,r.positions);return ids;
}

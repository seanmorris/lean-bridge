/** @file Replay the eight Pulse builds and their downstream app moves from one original, successful GitHub upload. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nestedProduct as product} from "./successor-native-nested.mjs";
import {nestedSdkLane} from "./successor-native-nested-upload.mjs";
import {inspectPulseSdk,pulseClient,pulsePositions} from "./successor-pulse-sdk.mjs";

export const pulseLane={...nestedSdkLane,run: 48909484080,job: 150420878657,verifier: "9c3e53b6cb7974087fb977b6e068e8078721224d",only: "native-pulse",tag: "unified-pulse",title: "pulse – stock pkg-config and CMake"};
export const pulseScope="successor-stock-native-pulse";
const hash=v=>sha256(canonicalJson(v)),passes=["first","second"];
/**
 * Reconstruct the complete comparison and check ordered job events, original SDKs, compiler records and caller observations.
 *
 * @param root - Digest-verified original upload.
 * @param events - Its authenticated job log lines.
 * @param read - Immutable product Git reader.
 */
export async function replayPulseUpload(root,events,read)
{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),rows=[],deployments={},trials={},inventory=["comparison.json"],order=[];
	for(const pass of passes)
	{
		deployments[pass]=[];trials[pass]=[];
		for(const route of ["ordinary","reviewed"])for(const host of ["c","cpp"])
		{
			pulseClient(host,read);const rel=join(pass,route,host),dir=join(root,rel),first=join(root,"first",route,host);
			const {row}=await inspectPulseSdk(dir,host,route,join(first,"handoff")),trialBytes=await readFile(join(dir,"trial.json")),trial=JSON.parse(trialBytes);assert.equal(trialBytes.toString(),canonicalJson(trial));
			for(const f of ["trial.json","binding-ir.json","host-export-evidence.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])
			{
				inventory.push(join(rel,f));if(pass==="second"&&f!=="trial.json")assert.deepEqual(await readFile(join(dir,f)),await readFile(join(first,f)),f);
			}
			const index=trials[pass].length;
			if(pass==="first")
			{rows.push(row);inventory.push(join(rel,"handoff",row.archive.path));}else assert.deepEqual(row,rows[index]);
			trials[pass].push(hash(trial));deployments[pass].push(trial);
			const prefix="Pulse "+pass+" "+route+" "+host+" ";order.push(prefix+"started "+c.roots[pass][index],prefix+"verified "+hash({row,trial}));
		}
	}
	const checked={product,verifier: pulseLane.verifier,roots: c.roots,rows,trials};assert.equal(raw.toString(),canonicalJson(checked));const comparison=sha256(raw);
	order.push("Pulse paired "+comparison);assert.deepEqual(events.filter(l=>/^Pulse (?:first |second |paired )/u.test(l)),order);assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...checked,comparison,deployments,positions: pulsePositions(rows,deployments)};
}
/**
 * Keep the historical Pulse receipts and other suite runs from satisfying this successor's deployment requirement.
 *
 * @param r - Saved verified hosted replay.
 */
export function verifiedPulsePositions(r)
{
	const {hosted,roots,rows,trials,deployments}=r,lane=pulseLane;
	assert.deepEqual([r.product,r.verifier,r.scope,hosted.run,hosted.job,hosted.attempt],[product,lane.verifier,pulseScope,lane.run,lane.job,1]);
	assert.match(hosted.log,/^[0-9a-f]{64}$/u);assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(r.comparison,hash({product,verifier: lane.verifier,roots,rows,trials}));for(const v of [roots,trials,deployments])assert.deepEqual(Object.keys(v).sort(),passes);
	assert.equal(new Set(Object.values(roots).flat()).size,8);
	for(const p of passes)
	{assert.equal(roots[p].length,4);roots[p].forEach(s=>assert.match(s,/^[0-9a-f]{64}$/u));assert.deepEqual(trials[p],deployments[p].map(hash));}
	const ids=pulsePositions(rows,deployments);assert.deepEqual(r.positions,ids);return ids;
}

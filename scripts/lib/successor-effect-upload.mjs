/** @file Replay two independent builds per host and author route, bound to each effect suite's original Actions upload. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nestedProduct as product} from "./successor-native-nested.mjs";
import {nestedSdkLane} from "./successor-native-nested-upload.mjs";
import {pulseSpec} from "./successor-pulse-sdk.mjs";
import {journalSpec} from "./successor-journal-sdk.mjs";
import {deliveryPositions,inspectDeliverySdk} from "./successor-effect-sdk.mjs";

const selection=(spec,run,job,verifier)=>({spec,scope: "successor-stock-native-"+spec.suite,lane: {...nestedSdkLane,run,job,verifier,only: "native-"+spec.suite,tag: "unified-"+spec.suite,title: spec.suite+" – stock pkg-config and CMake"}});
export const effectUploads={
	pulse: selection(pulseSpec,48909484080,150420878657,"9c3e53b6cb7974087fb977b6e068e8078721224d")
	, journal: selection(journalSpec,48910513784,150424359719,"73f94eb956a85dd7dd2251afbf61c88f47691347")
};
const hash=v=>sha256(canonicalJson(v)),passes=["first","second"];
/**
 * Reconstruct the complete comparison and check ordered job events, original SDKs, compiler records and caller observations.
 *
 * @param selection - Trusted original suite and hosted origin.
 * @param root - Digest-verified original upload.
 * @param events - Its authenticated job log lines.
 * @param read - Immutable product Git reader.
 * @param checkCapture - Optional validator that authenticates the build captures against both author rows.
 */
export async function replayEffectUpload(selection,root,events,read,checkCapture)
{
	const {spec,lane}=selection;
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),rows=[],deployments={},trials={},inventory=["comparison.json"],order=[];
	for(const pass of passes)
	{
		deployments[pass]=[];trials[pass]=[];
		for(const route of ["ordinary","reviewed"])for(const host of ["c","cpp"])
		{
			spec.client(host,read);const rel=join(pass,route,host),dir=join(root,rel),first=join(root,"first",route,host);
			const {row}=await inspectDeliverySdk(spec,dir,host,route,join(first,"handoff")),trialBytes=await readFile(join(dir,"trial.json")),trial=JSON.parse(trialBytes);assert.equal(trialBytes.toString(),canonicalJson(trial));
			for(const f of ["trial.json","binding-ir.json","host-export-evidence.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])
			{
				inventory.push(join(rel,f));if(pass==="second"&&f!=="trial.json")assert.deepEqual(await readFile(join(dir,f)),await readFile(join(first,f)),f);
			}
			const index=trials[pass].length;
			if(pass==="first")
			{rows.push(row);inventory.push(join(rel,"handoff",row.archive.path));}else assert.deepEqual(row,rows[index]);
			trials[pass].push(hash(trial));deployments[pass].push(trial);
			const prefix=spec.module+" "+pass+" "+route+" "+host+" ";order.push(prefix+"started "+c.roots[pass][index]);
			if(checkCapture)order.push(prefix+"compiler "+hash(c.captures[(pass==="second"?4:0)+index]));
			order.push(prefix+"verified "+hash({row,trial}));
		}
	}
	const checked={
		product: checkCapture?lane.artifactProduct:product
		, verifier: lane.verifier
		, roots: c.roots
		, rows
		, trials
		,
		...checkCapture?{captures: c.captures,captureHash: checkCapture(c.captures,rows)}:{}};
	assert.equal(raw.toString(),canonicalJson(checked));const comparison=sha256(raw);
	order.push(spec.module+" paired "+comparison);const selected=events.filter(l=>["first","second","paired"].some(w=>l.startsWith(spec.module+" "+w+" ")));assert.deepEqual(selected,order);assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...checked,comparison,deployments,positions: deliveryPositions(spec,rows,deployments)};
}
/**
 * Keep historical receipts and other suite runs from satisfying this successor's deployment requirement.
 *
 * @param selection - Trusted original suite and hosted origin.
 * @param r - Saved verified hosted replay.
 */
export function verifiedEffectPositions(selection,r)
{
	const {spec,scope,lane}=selection;
	const {hosted,roots,rows,trials,deployments}=r;
	assert.deepEqual([r.product,r.verifier,r.scope,hosted.run,hosted.job,hosted.attempt],[product,lane.verifier,scope,lane.run,lane.job,1]);
	assert.match(hosted.log,/^[0-9a-f]{64}$/u);assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(r.comparison,hash({product,verifier: lane.verifier,roots,rows,trials}));for(const v of [roots,trials,deployments])assert.deepEqual(Object.keys(v).sort(),passes);
	assert.equal(new Set(Object.values(roots).flat()).size,8);
	for(const p of passes)
	{assert.equal(roots[p].length,4);roots[p].forEach(s=>assert.match(s,/^[0-9a-f]{64}$/u));assert.deepEqual(trials[p],deployments[p].map(hash));}
	const ids=deliveryPositions(spec,rows,deployments);assert.deepEqual(r.positions,ids);return ids;
}

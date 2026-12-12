/** @file Reconstruct both original Wasmtime installs from the retained compiler models, SDK bytes, trials and hosted log. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {liveProduct,liveHarness} from "./successor-dependent-sdks.mjs";
import {defaultsLane} from "./successor-native-defaults-upload.mjs";
import {inspectWitSpecialPackage,checkWitSpecialTrial,witSpecialPositions,witSpecialTrees} from "./successor-wit-specializations.mjs";

const hash=v=>sha256(canonicalJson(v)),scope="successor-installed-wit-specializations";
export const witSpecialLane={...defaultsLane,verifier: "89c5ce377deb6bc34b2ce055d6042c8640ab776b",run: 48908016519,job: 150415874943,tag: "unified-specialized-wit",only: "specialized-wit",title: "Closed specializations in Wasmtime",execution: "Build both author routes twice and exercise the installed consumers after relocation",maxMiB: 180};
/**
 * Restore all original per-build facts, keeping the independently compiled host executables distinct.
 *
 * @param root - Verified original Actions ZIP contents.
 * @param events - Original ordered hosted job messages.
 * @param lane - Original producer identity.
 */
export async function replayWitSpecialUpload(root,events,lane)
{
	const rows=[],order=[],inventory=["comparison.json"];
	for(const route of Object.keys(witSpecialTrees))
	{
		let first;const trials=[];
		for(const pass of ["first","second"])
		{
			const dir=join(route,pass),folder=join(root,dir),row=await inspectWitSpecialPackage(folder,route,join(root,route,"first/handoff"));
			const raw=await readFile(join(folder,"trial.json")),trial=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(trial));
			checkWitSpecialTrial(trial,row.providers);trials.push(trial);const prefix="Specialized WIT "+route+" "+pass+" ";
			order.push(prefix+"started "+trial.author,prefix+"verified "+hash({row,trial}));
			for(const f of ["trial.json","model.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"])inventory.push(join(dir,f));
			if(pass==="first")
			{first=row;inventory.push(join(dir,"handoff",row.archive.path));}else assert.deepEqual(row,first);
		}
		rows.push({...first,trials});
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	const c={product: liveProduct,harness: liveHarness,verifier: lane.verifier,rows},raw=await readFile(join(root,"comparison.json"));assert.equal(raw.toString(),canonicalJson(c));
	const comparison=sha256(raw);order.push("Specialized WIT paired "+comparison);assert.deepEqual(events.filter(l=>/^Specialized WIT (?:ordinary-source |reviewed-ir |paired )/u.test(l)),order);
	return {scope,...c,comparison,positions: witSpecialPositions(rows)};
}
/**
 * Reject another job, attempt or product, modified observations, and positions without a real public call.
 *
 * @param r - Verified durable hosted receipt.
 * @param lane - Trusted run and job independent of the uploaded data.
 */
export function verifiedWitSpecialPositions(r,lane=witSpecialLane)
{
	const {hosted,product,harness,verifier,rows}=r;
	assert.deepEqual([r.scope,product,harness,verifier,hosted.run,hosted.job,hosted.attempt],[scope,liveProduct,liveHarness,lane.verifier,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.log,/^[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(r.comparison,hash({product,harness,verifier,rows}));const ids=witSpecialPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

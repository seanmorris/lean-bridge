/** @file Independently recheck two release builds and all stock nested record consumer observations from one original first-attempt job. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {inspectNestedSdk,nestedDeploymentPositions,nestedHosts,nestedProduct,nestedRoutes,nestedTrees} from "./successor-native-nested.mjs";

export const nestedSdkLane={
	verifier: "cfe57d689e76d6f1c527d414bc8de7f912581922"
	, run: 48898103608
	, job: 150381807325
	, only: "native-nested-sdk"
	, artifactPrefix: ""
	, artifactProduct: nestedProduct
	, tag: "unified-native-nested"
	, workflow: "successor-native-values.yml"
	, title: "nested-records – stock pkg-config and CMake"
	, setup: ["Prepare compilers and preflight the verifier checkout"]
	, execution: "Exercise the unchanged public callers before and after relocation"
	, uploadStep: "Retain both original runs and the distinct release archives"
	, requireSuccess: true
	, maxMiB: 255
};
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),passes=["first","second"];
/**
 * Read the closed ZIP inventory, actual archives, both sets of receipts, and per-executable loader observations.
 *
 * @param root - Digest-verified original upload root.
 * @param events - Lines emitted by the pinned job.
 * @param read - Read only immutable candidate source.
 */
export async function replayNestedSdk(root,events,read)
{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),inventory=["comparison.json"],order=[],deployments={};
	assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual([c.product,c.verifier,c.trees],[nestedProduct,nestedSdkLane.verifier,nestedTrees]);
	for(const pass of passes)
	{
		const rows=[];deployments[pass]=[];
		for(const route of nestedRoutes)
		{
			const dir=join(pass,route),folder=join(root,dir);inventory.push(join(dir,"model.json"));
			const blobDir=join(root,"first",route),checked=await inspectNestedSdk(folder,route,read,async ({row})=>{
				const file=row.profile+".json",b=await readFile(join(folder,file)),trial=JSON.parse(b);
				assert.equal(b.toString(),canonicalJson(trial));inventory.push(join(dir,file));return trial;
			},blobDir);
			for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])
			{
				inventory.push(join(dir,"handoff",f));if(pass==="second")assert.deepEqual(await readFile(join(folder,"handoff",f)),await readFile(join(blobDir,"handoff",f)));
			}
			for(const {row,trial} of checked)
			{
				if(pass==="first")inventory.push(join(dir,"handoff",row.archive.path));
				rows.push(row);deployments[pass].push(trial);
			}
			order.push("Nested SDK "+pass+" "+route+" started "+c.roots[pass][route],"Nested SDK "+pass+" "+route+" verified "+hash(checked));
		}
		assert.deepEqual(rows,c.rows);assert.deepEqual(deployments[pass].map(hash),c.trials[pass]);
	}
	const comparison=sha256(raw);order.push("Nested SDK paired "+comparison);
	assert.deepEqual(events.filter(s=>/^Nested SDK (?:first |second |paired )/u.test(s)),order);assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...c,comparison,deployments,positions: await nestedDeploymentPositions(c.rows)};
}
/**
 * Keep stock, physically relocated C and C++ deployment distinct from a compiler refusal or a source-only check.
 *
 * @param r - Durable replay receipt, including all original observed provider paths.
 */
export async function verifiedNestedSdkPositions(r)
{
	const {product,verifier,trees,roots,rows,trials,hosted,deployments}=r,lane=nestedSdkLane;
	assert.deepEqual([r.scope,product,verifier,trees,hosted.run,hosted.job,hosted.attempt],["successor-stock-nested-records",nestedProduct,lane.verifier,nestedTrees,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(hash({product,verifier,trees,roots,rows,trials}),r.comparison);for(const o of [roots,trials,deployments])assert.deepEqual(Object.keys(o).sort(),passes);
	for(const pass of passes)
	{
		assert.deepEqual(Object.keys(roots[pass]).sort(),nestedRoutes);Object.values(roots[pass]).forEach(hex);
		assert.equal(deployments[pass].length,4);assert.deepEqual(deployments[pass].map(hash),trials[pass]);
		for(const [i,trial] of deployments[pass].entries())
		{
			const row=rows[i];assert.ok(nestedHosts.includes(row.profile));
			checkValueTrial(trial,row,"nested-records",deployments.first[i].buildTree.selected);
		}
	}
	assert.equal(new Set(passes.flatMap(p=>Object.values(roots[p]))).size,4);
	const ids=await nestedDeploymentPositions(rows);assert.deepEqual(r.positions,ids);return ids;
}

/** @file Independently recheck two release builds and all stock nested record consumer observations from one original first-attempt job. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {inspectNestedSdk,nestedDeploymentPositions,nestedHosts,nestedProduct,nestedRoutes,nestedTrees} from "./successor-native-nested.mjs";
import {inspectSubtypeSite,subtypeSiteFamily,subtypeSitePositions} from "./successor-native-subtype-sites.mjs";
import {checkSpecializationControls,inspectSpecializations,specializationSdkPositions,specializationTrees} from "./successor-native-specializations.mjs";
import {containerSpec} from "./successor-native-container-sites.mjs";
import {fixedFinSpec} from "./successor-fixed-fin-sdk.mjs";
import {nativeFinCallbackSpec} from "./successor-native-fin-callbacks.mjs";
import {nativeRecursiveFieldSpec} from "./successor-native-recursive-field.mjs";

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
const subtypeJobs={scalar: [48900230306,150389085846],field: [48900235450,150389103325]};
const fieldJobs={aliases: [48904070039,150402285484],lists: [48904432102,150403531028]};
const finCallbacks={"fin-callback-input": [48919101660,150453480927],"fin-callback-reply": [48919102108,150453481181]};
/**
 * Select the pinned producer and mathematical sites before reading its upload.
 *
 * @param suite - Which original fixture was deployed.
 */
export function stockSdkReplaySpec(suite)
{
	if(suite==="nested-records")return {lane: nestedSdkLane,scope: "successor-stock-nested-records",trees: nestedTrees,label: "Nested SDK",inspect: inspectNestedSdk,positions: nestedDeploymentPositions};
	if(suite==="recursive-field")
	{
		const {pins,inspect,positions}=nativeRecursiveFieldSpec;
		const lane={...nestedSdkLane,verifier: "d54f6473eda2ac45d490cd7085bc807856534090",run: 48920800551,job: 150459229173,only: "native-recursive-field",tag: "unified-recursive-field",title: suite+" – stock pkg-config and CMake"};
		return {lane,scope: "successor-installed-"+suite,trees: pins,label: suite+" SDK",inspect,positions};
	}
	if(Object.hasOwn(finCallbacks,suite))
	{
		const [run,job]=finCallbacks[suite],{pins,inspect,positions}=nativeFinCallbackSpec(suite);
		const lane={...nestedSdkLane,verifier: "0306df5d6f321333478677d70d60eb7371c3d723",run,job,only: "native-"+suite,tag: "unified-"+suite,title: suite+" – stock pkg-config and CMake"};
		return {lane,scope: "successor-installed-"+suite,trees: pins,label: suite+" SDK",inspect,positions};
	}
	if(suite==="fixed-fin")
	{
		const lane={...nestedSdkLane,verifier: "f6ab42c3391810a647a9b100652b4a1faeea8631",run: 48908482405,job: 150417457165,tag: "unified-fixed-fin",only: "native-fixed-fin",title: "fixed-fin – stock pkg-config and CMake"};
		return {lane,scope: "successor-stock-fixed-fin",trees: fixedFinSpec.pins,label: "fixed-fin SDK",inspect: fixedFinSpec.inspect,positions: fixedFinSpec.positions};
	}
	if(Object.hasOwn(fieldJobs,suite))
	{
		const [run,job]=fieldJobs[suite],{pins,inspect,positions}=containerSpec(suite);
		const lane={...nestedSdkLane,verifier: "fe80d89af285f5d829cd7241ae577c2a50dcd91e",run,job,only: "native-"+suite,tag: "unified-"+suite,title: suite+" – stock pkg-config and CMake"};
		return {lane,scope: "successor-stock-"+suite,trees: pins,label: suite+" SDK",inspect,positions};
	}
	assert.ok(["subtype-scalar","subtype-field","specializations"].includes(suite));
	const spec=suite==="specializations",f=suite.slice(8),[run,job]=spec?[48901556351,150393612593]:subtypeJobs[f];
	const verifier=spec?"12b69b36bee361afd2335ce202ce454f796454ae":"76d8c9ace62ff2af5764ac2655de64ae3fc145c9";
	const lane={...nestedSdkLane,verifier,run,job,only: "native-"+suite,tag: "unified-"+suite,title: suite+" – stock pkg-config and CMake"};
	if(spec)return {lane,scope: "successor-stock-specializations",trees: specializationTrees,label: suite+" SDK",inspect: inspectSpecializations,positions: specializationSdkPositions,checkControls: checkSpecializationControls};
	return {lane,scope: "successor-stock-"+suite,trees: subtypeSiteFamily(f).trees,label: suite+" SDK",inspect: (...args)=>inspectSubtypeSite(f,...args),positions: rows=>subtypeSitePositions(f,rows)};
}
/**
 * Read the closed ZIP inventory, actual archives, both sets of receipts, and per-executable loader observations.
 *
 * @param root - Digest-verified original upload root.
 * @param events - Lines emitted by the pinned job.
 * @param read - Read only immutable candidate source.
 * @param suite - Original fixture, fixed by the caller, not selected by uploaded data.
 * @param repair - For a new product, select its immutable origin and reinstall the original archives.
 */
export async function replayNestedSdk(root,events,read,suite="nested-records",repair=null)
{
	const spec=stockSdkReplaySpec(suite),{label}=spec;
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),inventory=["comparison.json"],order=[],deployments={};
	const installs=[];assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual([c.product,c.verifier,c.trees],[repair?.product??nestedProduct,repair?.verifier??spec.lane.verifier,spec.trees]);
	for(const pass of passes)
	{
		const rows=[];deployments[pass]=[];
		for(const route of nestedRoutes)
		{
			const dir=join(pass,route),folder=join(root,dir);inventory.push(join(dir,"model.json"));
			const blobDir=join(root,"first",route),checked=await spec.inspect(folder,route,read,async ({row,caller,selected,stdout})=>{
				const file=row.profile+".json",b=await readFile(join(folder,file)),trial=JSON.parse(b);
				if(repair&&pass==="first")
				{
					const installed=await repair.install(suite,{...row,siteSpec: {suite,stdout}},join(blobDir,"handoff",row.archive.path),caller,selected);
					checkValueTrial(installed,row,suite,selected);if(spec.checkControls)await spec.checkControls(row,installed);installs.push(installed);
				}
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
			order.push(label+" "+pass+" "+route+" started "+c.roots[pass][route],label+" "+pass+" "+route+" verified "+hash(checked));
		}
		assert.deepEqual(rows,c.rows);assert.deepEqual(deployments[pass].map(hash),c.trials[pass]);
	}
	const comparison=sha256(raw);order.push(label+" paired "+comparison);
	assert.deepEqual(events.filter(s=>/^[A-Za-z0-9-]+ SDK (?:first |second |paired )/u.test(s)),order);assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	if(repair&&c.product!==nestedProduct)assert.deepEqual(events.filter(s=>s.startsWith("SDK build capture ")),c.captures.map(v=>["SDK build capture",suite,v.pass,v.route==="ordinary-source"?"ordinary":"reviewed",hash(v)].join(" ")));
	return {...c,comparison,deployments,positions: await spec.positions(c.rows),...repair?{installs}:{}};
}
/**
 * Keep stock, physically relocated C and C++ deployment distinct from a compiler refusal or a source-only check.
 *
 * @param r - Durable replay receipt, including all original observed provider paths.
 * @param suite - Expected fixture, from the ledger.
 */
export async function verifiedNestedSdkPositions(r,suite="nested-records")
{
	const {product,verifier,trees,roots,rows,trials,hosted,deployments}=r,spec=stockSdkReplaySpec(suite),{lane}=spec;
	assert.deepEqual([r.scope,product,verifier,trees,hosted.run,hosted.job,hosted.attempt],[spec.scope,nestedProduct,lane.verifier,spec.trees,lane.run,lane.job,1]);
	assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);hex(hosted.log);assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=lane.maxMiB*1024**2);
	assert.equal(hash({product,verifier,trees,roots,rows,trials}),r.comparison);for(const o of [roots,trials,deployments])assert.deepEqual(Object.keys(o).sort(),passes);
	for(const pass of passes)
	{
		assert.deepEqual(Object.keys(roots[pass]).sort(),nestedRoutes);Object.values(roots[pass]).forEach(hex);
		assert.equal(deployments[pass].length,4);assert.deepEqual(deployments[pass].map(hash),trials[pass]);
		for(const [i,trial] of deployments[pass].entries())
		{
			const row=rows[i];assert.ok(nestedHosts.includes(row.profile));
			checkValueTrial(trial,row,suite,deployments.first[i].buildTree.selected);
			if(spec.checkControls)await spec.checkControls(row,trial);
		}
	}
	assert.equal(new Set(passes.flatMap(p=>Object.values(roots[p]))).size,4);
	const ids=await spec.positions(rows);assert.deepEqual(r.positions,ids);return ids;
}

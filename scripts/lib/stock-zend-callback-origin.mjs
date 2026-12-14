/** @file Authenticate the original and repaired callback compilers independently of all later stock installs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {fetchCandidateTrialOrigin,checkTrialBatches} from "./candidate-trial-origin.mjs";
import {callbackToolLog} from "./candidate-zend-callback-replay.mjs";
import {callbackProducer,callbackIndependent} from "./candidate-zend-callback-receipt.mjs";
import {verifyZendCallbackSuite} from "./candidate-zend-callback-cells.mjs";

export const callbackSuites=["fin","subtype"],callbackRoutes=["ordinary-source","reviewed-ir"];
export const repairedCallbackProducer={verifier: "fbc873d0bd8458d3eccd2e2698e41c017a117da5",run: 49414383896,job: 152097957955};
const originalBatches=Object.fromEntries(callbackSuites.map(s=>[s,{start: "clean Zend callback "+s+" build and installed directional refinement callers",finish: "Verified Zend callback "+s+" directional refinement routes: "}]));
export const originalCallbackSpec={
	verifier: callbackProducer.verifier
	, groups: callbackRoutes
	, workflow: "candidate-zend-signatures.yml"
	, tag: "ci/vo1224-zend-refined-callbacks/"
	, title: "Install wasm32 PHP signature releases in Node and Chromium"
	, batches: originalBatches
	, steps: [
		"Check out verifier"
		, "Check out the immutable candidate"
		, "Check frozen signature inputs and install build prerequisites"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"
		, "Verify that the shared PHP-Wasm runtime is ready"
		, ...callbackSuites.flatMap(s=>["Build and install both "+s+" callback author routes",...callbackRoutes.map(r=>"Retain "+s+" callback "+r+" handoffs and both sets of installed callers")])
	]
	, uploads: Object.fromEntries(callbackSuites.flatMap(s=>callbackRoutes.map(r=>[s+"/"+r,["zend-callback-"+s+"-"+r+"-",192]])))
};
export const repairedCallbackSpec={
	verifier: repairedCallbackProducer.verifier
	, groups: callbackRoutes
	, workflow: "repaired-zend-callbacks.yml"
	, tag: "ci/vo1224-repaired-zend-callbacks/"
	, title: "Build complete Fin and Subtype wasm32 authors twice"
	, batches: Object.fromEntries(callbackSuites.map(s=>[s,{start: "clean PHP-Wasm "+s+" callback compiler build",finish: "Verified four PHP-Wasm "+s+" callback cold builds: "}]))
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Verify immutable callback inputs and prepare pinned Lean"
		, "Prepare the locked PHP-Wasm compiler SDK"
		, "Restore only the authenticated matching shared runtime"
		, "Capture eight complete uncached callback builds"
		, ...callbackSuites.flatMap(s=>["Retain complete "+(s==="fin"?"Fin":"Subtype")+" ordinary source packages and captures","Retain complete "+(s==="fin"?"Fin":"Subtype")+" reviewed IR packages and captures"])
	]
	, uploads: Object.fromEntries(callbackSuites.flatMap(s=>callbackRoutes.map(r=>[s+"/"+r,["zend-callback-builds-"+s+"-"+r+"-"+product+"-",128]])))
};
/**
 * Bind the independent log to both complete replay summaries in order.
 *
 * @param events - Original timestamp-stripped runner log lines.
 */
function independentOrder(events)
{
	const lines=[],comparison={};for(const s of callbackSuites)
	{
		const prefix=s+": independently reinstalled all eight original/boundary clients across both clean builds of both routes: ",found=events.filter(x=>x.startsWith(prefix));assert.equal(found.length,1);lines.push(found[0]);comparison[s]=found[0].slice(prefix.length);assert.match(comparison[s],/^[a-f0-9]{64}$/u);
	}assert.deepEqual(events.filter(l=>lines.includes(l)),lines);return {series: {},comparison};
}
export const callbackIndependentSpec={
	verifier: callbackIndependent
	, tag: "ci/vo1224-zend-refined-callbacks-replay/"
	, workflow: "candidate-zend-callbacks-replay.yml"
	, title: "Reinstall both callback refinements in Node and Chromium without the SDK"
	, groups: ["receipt"]
	, steps: [
		"Prepare the consumer tools without the producer runtime or SDK"
		, "Authenticate four uploads and run fresh relocated installs"
		, "Retain authenticated summaries and independent installed observations"
	]
	, uploads: {receipt: ["zend-callbacks-reinstalled-",128]}
	, checkOrder: independentOrder
};
/** Read only canonical, independently accepted historical observations; these are expectations, not new runs. */
export function originalCallbackReferences()
{
	const read=name=>{const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url)),value=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(value));return {raw,value};},v=read("zend-callback-reinstall");assert.equal(sha256(v.raw),"c222611bdbae6c0a8840b7d140b9e181415bc435894f0498e793ad3abce73f21");const suites={};for(const suite of callbackSuites)
	{
		const r=read("zend-callback-"+suite);assert.equal(sha256(r.raw),v.value.receipts[suite]);assert.equal(verifyZendCallbackSuite(r.value,suite).length,4);suites[suite]=r.value;
	}return {verification: v.value,suites};
}
/**
 * Revalidate the terminal first attempt and every original upload before opening any handoff.
 *
 * @param repair - Whether to authenticate the repaired compiler rather than the original producer.
 */
export function fetchStockCallbackOrigin(repair)
{
	if(repair)return fetchCandidateTrialOrigin(repairedCallbackSpec,repairedCallbackProducer);
	const tools={};
	/**
	 * Join the original runner tool measurements to the ordered build records.
	 *
	 * @param events - Original timestamp-stripped producer log.
	 */
	function checkOrder(events)
	{
		for(const [i,s]of callbackSuites.entries())tools[s]=callbackToolLog(events,callbackRoutes[0]+"/first: "+originalBatches[s].start,i?originalBatches[callbackSuites[i-1]].finish:null);return checkTrialBatches(events,callbackRoutes,originalBatches);
	}return {...fetchCandidateTrialOrigin({...originalCallbackSpec,checkOrder},callbackProducer),tools};
}
/**
 * Preserve the authenticated runner identity without retaining unrelated API fields.
 *
 * @param origin - Fully authenticated original Actions metadata.
 */
export const callbackProvenance=origin=>({hosted: origin.hosted,log: origin.log,comparison: origin.comparison,builds: origin.builds,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([k,a])=>[k,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))});

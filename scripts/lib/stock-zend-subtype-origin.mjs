/** @file Authenticate both full scalar Subtype compiler generations and their independently accepted original receipt. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {zendSubtypeKeys} from "./candidate-zend-subtype-cells.mjs";
export const scalarSubtypeRoutes=["ordinary-source","reviewed-ir"];
export const scalarSubtypeControl="cb002de04f4d3196b81bae2e87049c7f4ebea99dd26300507e3a6b94d3b447b0";
export const scalarSubtypeOriginal={verifier: "ba4c3772c6fed8b2a5f92095c31a7befdef16c20",run: 48353212357,job: 148479162847};
export const scalarSubtypeRepaired={verifier: "b5ec2c3bd55b2570270bc1e96c5c745d0b27a3ff",run: 49422190222,job: 152125220559};
export const scalarSubtypeIndependent={verifier: "35b5eba1cebacd8287d898b83d60b38860a6dce5",run: 48356179360,job: 148489919433};
/**
 * Bind the independent original replay log to the accepted complete receipt.
 *
 * @param events - Original timestamp-stripped replay log.
 */
function independentOrder(events)
{
	const prefix="Verified subtype PHP-Wasm receipt: ";assert.deepEqual(events.filter(e=>e.startsWith(prefix)),[prefix+scalarSubtypeControl]);return {series: {},comparison: {subtype: scalarSubtypeControl}};
}
export const scalarSubtypeIndependentSpec={
	verifier: scalarSubtypeIndependent.verifier
	, workflow: "candidate-zend-subtype-replay.yml"
	, tag: "ci/vo1224-zend-subtype-replay/"
	, title: "Verify original PHP-Wasm Subtype packages and all installed observations"
	, groups: ["receipt"]
	, steps: ["Install the verifier dependencies","Authenticate original job, executions, and package contents","Retain only the checked receipt"]
	, uploads: {receipt: ["zend-subtype-verified-",2]}
	, checkOrder: independentOrder
};
export const scalarSubtypeOriginalSpec={
	verifier: scalarSubtypeOriginal.verifier
	, groups: scalarSubtypeRoutes
	, workflow: "candidate-zend-signatures.yml"
	, tag: "ci/vo1224-zend-subtype/"
	, title: "Install wasm32 PHP signature releases in Node and Chromium"
	, batches: {subtype: {start: "clean Zend direct Subtype build and installed constructor and projected result callers",finish: "Verified Zend direct Subtype constructor and projected result routes: "}}
	, steps: [
		"Check out verifier", "Check out the immutable candidate"
		, "Check frozen signature inputs and install build prerequisites"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"
		, "Verify that the shared PHP-Wasm runtime is ready"
		, "Install both clean direct Subtype builds in Node and Chromium"
		, ...scalarSubtypeRoutes.map(r=>"Retain "+r+" Subtype archives and applications")
	]
	, uploads: Object.fromEntries(scalarSubtypeRoutes.map(r=>[r,["zend-subtype-"+r+"-",128]]))
};
export const scalarSubtypeRepairedSpec={
	verifier: scalarSubtypeRepaired.verifier
	, groups: scalarSubtypeRoutes
	, workflow: "repaired-zend-subtype.yml"
	, tag: "ci/vo1224-repaired-zend-subtype/"
	, title: "Build complete scalar Subtype wasm32 authors twice"
	, batches: {"direct-subtype": {start: "clean PHP-Wasm direct-subtype compiler build",finish: "Verified four PHP-Wasm direct-subtype cold builds: "}}
	, steps: [
		"Check out the verifier", "Check out the immutable candidate"
		, "Verify immutable scalar Subtype inputs and prepare pinned Lean"
		, "Prepare the locked PHP-Wasm compiler SDK"
		, "Restore only the authenticated matching shared runtime"
		, "Capture four complete uncached scalar Subtype builds"
		, "Retain complete scalar Subtype ordinary source packages and captures"
		, "Retain complete scalar Subtype reviewed IR packages and captures"
	]
	, uploads: Object.fromEntries(scalarSubtypeRoutes.map(r=>[r,["zend-subtype-builds-"+r+"-"+product+"-",128]]))
};
/** Read the complete independently accepted original twelve-export receipt before inspecting any new capture. */
export function scalarSubtypeHistory()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/zend-subtype.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),scalarSubtypeControl);assert.equal(raw.toString(),canonicalJson(r));assert.equal(zendSubtypeKeys(r).length,4);return r;
}
/**
 * Accept original uploaded compiler evidence only from its successful first attempt, with ordered cold results.
 *
 * @param repaired - Select the original or repaired compiler producer.
 */
export const fetchScalarSubtypeOrigin=repaired=>fetchCandidateTrialOrigin(repaired?scalarSubtypeRepairedSpec:scalarSubtypeOriginalSpec,repaired?scalarSubtypeRepaired:scalarSubtypeOriginal);

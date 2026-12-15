/** @file Reopen all four retained builds and match their installed callers to the original producer's ordered output. */
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {directFinRoutes as routes} from "./lib/candidate-direct-fin.mjs";
import {replayInstalledSignatures} from "./lib/replay-installed-signatures.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {zendSubtypeInputs,zendSubtypePins} from "./lib/candidate-zend-subtype.mjs";
import {replayZendSignatureRoute} from "./lib/candidate-zend-signature-replay.mjs";

const verifier="ba4c3772c6fed8b2a5f92095c31a7befdef16c20",ids={run: 48353212357,job: 148479162847};
const spec={
	verifier
	, groups: routes
	, workflow: "candidate-zend-signatures.yml"
	, tag: "ci/vo1224-zend-subtype/"
	, title: "Install wasm32 PHP signature releases in Node and Chromium"
	, batches: {subtype: {start: "clean Zend direct Subtype build and installed constructor and projected result callers",finish: "Verified Zend direct Subtype constructor and projected result routes: "}}
	, steps: [
		"Check out verifier"
		, "Check out the immutable candidate"
		, "Check frozen signature inputs and install build prerequisites"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"
		, "Verify that the shared PHP-Wasm runtime is ready"
		, "Install both clean direct Subtype builds in Node and Chromium"
		, ...routes.map(r=>"Retain "+r+" Subtype archives and applications")]
	, uploads: Object.fromEntries(routes.map(r=>[r,["zend-subtype-"+r+"-",128]]))};
const [checkout,out,...rest]=process.argv.slice(2);assert.ok(checkout&&out&&!rest.length);
await replayInstalledSignatures([checkout,"subtype",out],{
	label: "PHP-Wasm"
	, scope: "installed-php-wasm-direct-subtype"
	, pins: {subtype: zendSubtypePins}
	, maxMiB: 128
	, origin: ()=>fetchCandidateTrialOrigin(spec,ids)
	, producer: ()=>({verifier})
	, replay: replayZendSignatureRoute
	, /**
	 * Prepare the original Zend Subtype inputs from the producer checkout.
	 *
	 * @param cwd - Path to the pinned producer.
	 */
	async inputs(cwd){
		const v=await zendSubtypeInputs(cwd),{inspectLeanProject}=await v.load("src/analyze/lean-project.mjs");
		const scratch=await mkdtemp(join(tmpdir(),"lb-zend-subtype-authors-"));try
		{
			for(const r of routes)
			{
				const d=join(scratch,r);await v.configure(d,r);assert.equal((await inspectLeanProject(d)).sourceTreeSha256,zendSubtypePins.trees[r]);
			}
		}finally
		{await rm(scratch,{recursive: true});}
		return v;
	}
});

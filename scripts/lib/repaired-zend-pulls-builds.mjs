/** @file Match current iterator builds to the source, package bytes, install graph and full cursor trace of the original. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {pullsBinding,pullsSource,pullsReviewSha,pullsTrace} from "./candidate-zend-pulls-check.mjs";
import {pullsInstallVerdict} from "./candidate-pulls-install-verdict.mjs";
import {verifiedPullsSignatures} from "./successor-php-wasm-pulls.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const config={"ordinary-source": "1f91c7927646975b9728e3fef1a94eec6d92c10c4cb52c4491f0776ae1d40989","reviewed-ir": "1a57e6735e98996be735371dff810bd70a0ddea9d3d040d9464ca4fb44a38fd6"};
/**
 * Read the previous PHP-Wasm iterator evidence.
 */
export async function earlierZendPulls()
{
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/php-wasm-iterator-hosted.json",import.meta.url));
	assert.equal(sha256(b),"0f1be7b65ce985ceb93be620d803dec180749b743053d344075e5bbaf6b71921");const old=JSON.parse(b);
	assert.equal(verifiedPullsSignatures(old).length,2);return old;
}
/**
 * Compare iterator compilations with the retained inputs.
 *
 * @param old - Original package record for the same author routes.
 * @param pins - Required producer and archive identities.
 */
export function checkPullsCompiles(old,pins)
{
	assert.deepEqual([pins.revision,pins.routes],[workshopPackageProduct,old.pins.routes]);
	assert.equal(pins.captures.length,4);const seen=new Set();let i=0;
	for(const route of Object.keys(config))for(const pass of ["a","b"])
	{
		const c=pins.captures[i++],ref=old.reports[pass+"-"+route];
		assert.deepEqual(c,{
			product: workshopPackageProduct
			, pass
			, route
			, author: c.author
			, output: c.output
			, targets: ["php-wasm"]
			, cache: {policy: "off",directory: null}
			, config: config[route]
			, tree: pullsSource[route]
			, review: route==="reviewed-ir"?pullsReviewSha:null
			, profile: "php-wasm-sync-io-v1"
			, binding: pullsBinding
			, packageSet: ref.packageSet
			, archives: ref.archives});
		for(const p of [c.author,c.output])
		{assert.match(p,/^[a-f0-9]{64}$/u);assert.ok(!seen.has(p),"repeated PHP-Wasm iterator build root");seen.add(p);}
	}
}
/**
 * Validate the deployed iterator packages and their calls.
 *
 * @param old - Original package record for the same author routes.
 * @param pins - Required producer and archive identities.
 * @param r - Installation evidence for the selected release.
 */
export function checkPullsDeployments(old,pins,r)
{
	checkPullsCompiles(old,pins);assert.deepEqual(r.trace,pullsTrace);assert.deepEqual(r.clients,old.clients);
	assert.deepEqual(r.reports,old.reports);
	const verdict=pullsInstallVerdict(r.reports,pins);assert.deepEqual(r.verdict,verdict);assert.deepEqual([verdict.status,verdict.installedRuns,verdict.changed],["passed-local-check",64,{}]);
}

/** @file Verify repaired Composer signature builds against both original author routes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {composerInputs,phpHash as hash,composerObservations} from "./candidate-composer-signatures.mjs";
import {composerDependency} from "./candidate-composer-package-replay.mjs";
import {replayComposerRoute} from "./candidate-composer-signature-replay.mjs";
import {composerSignatureKeys} from "./candidate-composer-signature-cells.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
export const composerSignatureHistoryPin="32b2d447c0bfc247a3ac884e38d050cba31fce6a35008810b2a9065b509f9b4c";
/**
 * Load the original Composer signature history.
 */
export async function composerSignatureHistory()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/composer-signatures.json",import.meta.url));assert.equal(sha256(raw),composerSignatureHistoryPin);
	const r=JSON.parse(raw);assert.equal(composerSignatureKeys(r).length,10);return r;
}
/**
 * Verify a Composer signature build against the original release inputs.
 *
 * @param capture - Recorded compiler invocation and outputs.
 * @param options - Expected Composer sources, model and release identities.
 * @param options.tree - Expected source tree digest.
 * @param options.binding - Public binding identity.
 * @param options.model - Binding model emitted for this route.
 * @param options.runtime - Runtime selected by the installed package.
 * @param options.receipt - Authenticated package receipt.
 * @param options.artifact - Published package or hosted upload under review.
 * @param config - Original author and consumer configuration.
 * @param review - Reviewed binding input.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkComposerSignatureBuild(capture,{tree,binding,model,runtime,receipt,artifact},config,review,route,pass,roots)
{
	assert.deepEqual(capture,{
		product
		, route
		, pass
		, tree
		, author: capture.author
		, output: capture.output
		, cache: {directory: null,policy: "off"}
		, targets: ["php-native"]
		, config
		, review
		, binding
		, model
		, runtime
		, receipt
		, archives: {"php-native": [artifact]}});
	for(const k of [capture.author,capture.output])
	{assert.match(k,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(k),"reused cold build root");roots.add(k);}
}
// Reopen the ZIP, signed-off source and both captured builds before publishing a compact comparison.
/**
 * Inspect the repaired Composer signature suite.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param suite - Selected application or signature suite.
 * @param root - Root directory for this isolated replay.
 * @param verifier - Revision of the independent verifier.
 */
export async function inspectRepairedComposerSignatures(checkout,suite,root,verifier)
{
	const historical=await composerSignatureHistory(),old=historical.suites[suite];assert.ok(old);
	const inputs=await composerInputs(checkout,suite,product),dependency=await composerDependency(inputs.load);
	const rows=[],roots=new Set();
	for(const route of Object.keys(old))
	{
		const parent=old[route],dir=join(root,route),origin={builds: {[suite]: {[route]: parent.group.trials.map(t=>t.semantic)}}};
		const {group,records}=await replayComposerRoute(dir,suite,route,origin,inputs,dependency,verifier);
		assert.deepEqual(group.tools,parent.group.tools);assert.deepEqual(records.first.pkg,parent.pkg,"different release members: "+suite+"/"+route);
		const builds=[];
		for(const pass of ["first","second"])
		{
			const {trial,pkg}=records[pass],config=sha256(await readFile(join(dir,pass,"lean-bridge.exports.json")));
			checkComposerSignatureBuild(trial.capture,pkg,config,route==="reviewed-ir"?sha256(canonicalJson(inputs.review)):null,route,pass,roots);
			assert.deepEqual(trial.release,parent.trials[pass].release);
			builds.push(trial.capture);
		}
		rows.push({route,group: hash(group),trials: group.trials,builds,observed: composerObservations(suite,inputs,"php-native",records.first.trial.clients["php-native"])});
	}
	assert.equal(roots.size,8);return {product,verifier,suite,history: composerSignatureHistoryPin,rows};
}

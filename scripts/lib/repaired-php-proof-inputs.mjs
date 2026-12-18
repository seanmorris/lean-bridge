/** @file Exact source inputs and public applications for the native/wasm32 PHP proof-erasure gate. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directProofErasureTargets,directProofErasureProofs,assertDirectProofErasureIr} from "../../tests/helpers/direct-proof-erasure-fixture.mjs";
import {directProofErasurePhpConsumerSource,directProofErasurePhpParameter} from "../../tests/helpers/direct-proof-erasure-php-report.mjs";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";
const hash=v=>sha256(canonicalJson(v));
export const phpProofProfiles=["php-native","php-wasm"],phpProofRoutes=["ordinary-source","reviewed-ir"];
export const phpProofPins={
	sources: "9b284c5e9eb2069c70c0bf121d76cdb476b3f865b0e835495ff2c31c6a9886ca"
	, review: "84a4be08a7feb7e781ec7ef09e707a03e1430571249d280420819b9d11ca5906"
	, "ordinary-source": {tree: "62cc63ed4c55e92ddc7cb858db1b887e561c8925c90f4ed8710bd68982ba5da6",snapshot: "fae711f5ed2fe5c15e7d0270720248cdc445d8cb868315c7b3be39cc70d1c332",config: "9a16c3cd6816cb677738173b831f86171b263040d9fe9a143458a5bdd7cdcb09"}
	, "reviewed-ir": {tree: "04f583e0031796edab5efb0c586ec3b9f02c25cf72a00030dcea8badaa5cf94b",snapshot: "ff92a4bc3094bb0c58f160fb8fb9b1fa89c3dcf1d0ddf9124e4f2e539f41b47a",config: "e679e9625ffcb62bfe6971f8cb444c13c6a3135ff7d20e826f8c6c4f76e4eaed"}
};
export const phpProofBoundaryOutput="proof-boundary:0,2147483647,4294967295;proofs:2;range:2;recovered:42\n";
export const phpProofZendSettings={"php-wasm": directProofErasureTargets["php-wasm"][1]};
/**
 * Prepare a proof-erasure request for the selected PHP layout.
 *
 * @param arrangement - Selected package installation layout.
 */
export function phpProofRequest(arrangement)
{
	assert.ok(["embedded","composer"].includes(arrangement));
	return JSON.stringify({module: "LeanDirectprooferasure",operations: {probe: "keep"},autoload: arrangement==="composer"?"vendor/autoload.php":"vendor/example/directprooferasure-php-wasm/bootstrap.php"})+"\n";
}
/**
 * Build the proof boundary caller for this route and profile.
 *
 * @param template - Original PHP application source template.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param profile - Selected host and toolchain profile.
 */
export function proofBoundarySource(template,route,profile)
{
	assert.ok(phpProofRoutes.includes(route)&&phpProofProfiles.includes(profile));const raw=template.toString();
	for(const marker of ["__WORD_CONSTRUCTOR__","__PARAMETER__"])assert.equal(raw.split(marker).length,2);
	return Buffer.from(raw.replace("__WORD_CONSTRUCTOR__",profile==="php-native"?"static fn(string $n): int => (int) $n":"static fn(string $n) => \\Brick\\Math\\BigInteger::of($n)")
		.replace("__PARAMETER__",directProofErasurePhpParameter(route==="ordinary-source"?"ordinary":"reviewed")));
}
/**
 * Compare original or boundary observations across the PHP runtimes.
 *
 * @param which - Original or boundary application.
 * @param executions - Recorded downstream application runs.
 */
export function checkPhpProofExecutions(which,executions)
{
	assert.ok(["original","boundary"].includes(which));assert.deepEqual(executions.map(x=>x.at).sort(),zendFinTuples);
	for(const e of executions)assert.deepEqual(e.observation,{output: which==="original"?"direct-proof-php:1005\n":phpProofBoundaryOutput,word_bits: 32,php: "8.4.1"});
}
/**
 * Validate the proof binding model for the author route.
 *
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkPhpProofModel(model,route)
{
	assert.ok(phpProofRoutes.includes(route));assertDirectProofErasureIr(model.bindingIr,"DirectProofErasure",[route==="ordinary-source"?"arg0":"value"]);
	assert.equal(model.exports.length,1);assert.deepEqual(model.exports[0].erasedProofs,directProofErasureProofs);assert.equal(model.exports[0].parameters.length,1);
}
/**
 * Prepare the pinned PHP proof fixtures and client sources.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function phpProofInputs(cwd,product=workshopPackageProduct)
{
	assert.ok([workshopPackageProduct,corpusCandidate].includes(product));const git=(...a)=>execFileSync("git",a,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href),sources={};
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const base="tests/fixtures/onboarding/direct-proof-erasure/";
	const paths=[...["LICENSE","DirectProofErasure.lean","lakefile.toml","lean-toolchain","package.json"].map(n=>base+n)
		, "tests/helpers/direct-proof-erasure-packages.mjs"
		, "tests/helpers/direct-proof-erasure-fixture.mjs"
		, "tests/helpers/direct-proof-erasure-php-report.mjs"
		, "tests/helpers/type-corpus-reviewed-ir.mjs"
		, "tests/fixtures/direct-proof-erasure-consumers/php.php"
		, "tests/helpers/type-corpus-php-wasm-browser.mjs"
		, "tests/helpers/type-corpus-php-wasm-evidence.mjs"
		, ...['php-wasm','php-wasm-node','php-wasm-browser'].map(n=>"tests/fixtures/type-corpus/consumers/"+n+".mjs")];
	const bytes={};for(const p of paths)
	{const b=git("show",product+":"+p);assert.deepEqual(await readFile(join(cwd,p)),b);sources[p]=sha256(b);bytes[p]=b;}
	const boundary=await readFile(new URL("../../tests/fixtures/candidate-php-proof/boundary.php",import.meta.url));sources["verifier:boundary.php"]=sha256(boundary);
	const {prepareDirectProofErasureProject}=await load("tests/helpers/direct-proof-erasure-packages.mjs"),{directProofErasureReview}=await load("tests/helpers/direct-proof-erasure-fixture.mjs");
	const review=directProofErasureReview(),caller=bytes["tests/fixtures/direct-proof-erasure-consumers/php.php"],client={},bounds={};
	if(product===workshopPackageProduct)assert.equal(hash(sources),phpProofPins.sources);assert.equal(hash(review),phpProofPins.review);
	for(const route of phpProofRoutes)
	{
		client[route]={};bounds[route]={};for(const profile of phpProofProfiles)
		{
			client[route][profile]=Buffer.from(directProofErasurePhpConsumerSource(caller.toString(),{route: route==="ordinary-source"?"ordinary":"reviewed",profile}));bounds[route][profile]=proofBoundarySource(boundary,route,profile);
		}
	}
	return {load,sources,review,reviewSha: hash(review),client,bounds,prepare: route=>{assert.ok(phpProofRoutes.includes(route));return prepareDirectProofErasureProject(null,{route: route==="ordinary-source"?"ordinary":"reviewed",profiles: phpProofProfiles});}};
}

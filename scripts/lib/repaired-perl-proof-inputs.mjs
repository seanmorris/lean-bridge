/** @file Pin ordinary/reviewed CPAN proof sources and the public rejection/recovery contract. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {assertDirectProofErasureIr,directProofErasureProofs} from "../../tests/helpers/direct-proof-erasure-fixture.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
const hash=v=>sha256(canonicalJson(v));
export const repairedPerlProofRoutes=["ordinary-source","reviewed-ir"];
export const repairedPerlProofPins={
	sources: "111c4af28fc902b3259d7da46ad32cf067683439419fbae9a793d33a31c11b51"
	, review: "84a4be08a7feb7e781ec7ef09e707a03e1430571249d280420819b9d11ca5906"
	, "ordinary-source": {tree: "544287303bb7224b43f7eb2a41695ebbfd8e5000492706adc4aefd4dd561f2e0",config: "1bb39888180356f9529c06836a2a0113ee47e9ced39f0c39da0c27d0a8f9eccc",snapshot: "4cf1dad1587665baab0d6bae956dbcdbc32f79a75e9b779b9f08037878d258f5"}
	, "reviewed-ir": {tree: "56920d805823569388d1bfe57734ad6d0026dcf27b06ca49b84b71eacae86c9e",config: "10f0ea2036cec378eba88343e8c0a5c2fc952457f8c75573ac0b4c41b4d319d6",snapshot: "e9e72d54ac0bcc4f9f310a006d9e3e9536992a33296e8c4770698fed8017c064"}
};
export const perlProofOriginalOutput="direct-proof-perl:1005\n";
export const repairedPerlProofBoundaryOutput="proof-boundary:0,2147483647,4294967295;arity:2;range:2;recovered:42\n";
/**
 * Verify the actual four producer interpreters instead of trusting their directory names.
 *
 * @param tools - Recorded toolchain and executable identities.
 */
export function checkPerlProofTools(tools)
{
	assert.deepEqual(Object.keys(tools).sort(),perlProofConfigs);
	for(const abi of perlProofConfigs)
	{assert.equal(tools[abi].configuration,abi);assertCheckedRecordPerlIdentity(abi,tools[abi].identity);assert.match(tools[abi].executableSha256,/^[a-f0-9]{64}$/u);}
	assert.equal(new Set(Object.values(tools).map(t=>t.executableSha256)).size,4);
}
/**
 * Pass the actual source capture into compilation instead of merely recording its expected digest.
 *
 * @param prepared - Prepared project and compiler inputs.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param outputRoot - Destination for this independent release.
 * @param environment - Process environment supplied to the build.
 */
export function perlProofBuildOptions(prepared,route,outputRoot,environment)
{
	assert.ok(repairedPerlProofRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,repairedPerlProofPins[route].snapshot);
	return {projectRoot: prepared.projectRoot,outputRoot,targets: ["cpan"],environment,lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Require the erased witnesses and the single genuine UInt32 runtime parameter.
 *
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkRepairedPerlProofModel(model,route)
{
	assert.ok(repairedPerlProofRoutes.includes(route));
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder,model.moduleName],["native-library-v1",64,"little","LeanBridge::DirectProofErasure"]);
	assertDirectProofErasureIr(model.bindingIr,"DirectProofErasure",[route==="ordinary-source"?"arg0":"value"]);
	assert.equal(model.exports.length,1);assert.equal(model.exports[0].parameters.length,1);assert.deepEqual(model.exports[0].erasedProofs,directProofErasureProofs);
}
/**
 * Validate the observable calls in every selected ABI and both mandatory installation modes.
 *
 * @param client - Downstream application under test.
 * @param source - Original source or archive input.
 * @param bounds - Expected boundary cases for the public client.
 * @param configurations - Perl interpreter configurations under test.
 */
export function checkPerlProofClient(client,source,bounds,configurations=perlProofConfigs)
{
	assert.ok(configurations.length&&new Set(configurations).size===configurations.length&&configurations.every(c=>perlProofConfigs.includes(c)));
	assert.deepEqual(client.installs.map(i=>[i.configuration,i.mode]),configurations.flatMap(c=>perlProofModes.map(m=>[c,m])));
	for(const row of client.installs)
	{
		assert.deepEqual([row.caller,row.probe,row.checks],[sha256(source),sha256(bounds),1005]);
		assert.deepEqual(row.cold,[perlProofOriginalOutput,repairedPerlProofBoundaryOutput]);assert.deepEqual(row.relocated,row.cold);
		for(const role of ["component","runtime"])assert.deepEqual([row.traces[role].archive,row.traces[role].operation],[client[role],row.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only"]);
	}
}
/**
 * Load only byte-checked files from the selected immutable product.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function repairedPerlProofInputs(cwd,product=workshopPackageProduct)
{
	assert.ok([workshopPackageProduct,corpusCandidate].includes(product));const git=(...a)=>execFileSync("git",a,{cwd});
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const base="tests/fixtures/onboarding/direct-proof-erasure/",sources={},bytes={};
	const paths=[...["LICENSE","DirectProofErasure.lean","lakefile.toml","lean-toolchain","package.json"].map(n=>base+n)
		, "tests/fixtures/direct-proof-erasure-consumers/perl.pl"
		, "tests/helpers/direct-proof-erasure-packages.mjs"
		, "tests/helpers/direct-proof-erasure-fixture.mjs"
		, "tests/helpers/type-corpus-reviewed-ir.mjs"
		, "tests/helpers/checked-record-perl-install.mjs"
		, "tests/helpers/copied-fixture-install.mjs"
		, "tests/helpers/perl-relocated-consumer.mjs"
		, "tests/helpers/package-set.mjs"
		, "scripts/build-perl-toolchains.mjs"
		, "src/release/cpan-install.mjs"
		, "src/release/cpan-install-trace.mjs"
		, "src/release/cpan-package.mjs"];
	for(const path of paths)
	{const b=git("show",product+":"+path);assert.deepEqual(await readFile(join(cwd,path)),b);sources[path]=sha256(b);bytes[path]=b;}
	if(product===workshopPackageProduct)
	{const p="tests/helpers/pkg-config-arguments.mjs",b=git("show",product+":"+p);assert.deepEqual(await readFile(join(cwd,p)),b);sources[p]=sha256(b);}
	const bounds=await readFile(new URL("../../tests/fixtures/candidate-perl-proof/boundary.pl",import.meta.url));sources["verifier:boundary.pl"]=sha256(bounds);
	if(product===workshopPackageProduct)assert.equal(hash(sources),repairedPerlProofPins.sources);
	const load=p=>import(pathToFileURL(join(cwd,p)).href),{prepareDirectProofErasureProject}=await load("tests/helpers/direct-proof-erasure-packages.mjs"),{directProofErasureReview}=await load("tests/helpers/direct-proof-erasure-fixture.mjs");
	const review=directProofErasureReview();assert.equal(hash(review),repairedPerlProofPins.review);
	return {
		load
		, sources
		, review
		, client: bytes["tests/fixtures/direct-proof-erasure-consumers/perl.pl"]
		, bounds
		, prepare: route=>{
			assert.ok(repairedPerlProofRoutes.includes(route));return prepareDirectProofErasureProject(null,{route: route==="ordinary-source"?"ordinary":"reviewed",profiles: ["perl"]});
		}
	};
}

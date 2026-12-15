/** @file Freeze the real CPAN caller and its Lean/IR authors independently of any historical report. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkEnvelope,configureEnvelope,envelopePins} from "./candidate-recursive-envelope.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
export const perlEnvelopeTargets={cpan: {module: "LeanBridge::Recursive"}};
export const perlEnvelopePins={
	sources: "65672d22c5494a3f72f301bcb7bdfa150bdcf842b49ab68ce8e170d81142f67b"
	, review: envelopePins.review
	, trees: {"ordinary-source": "70f85b399c89fceb28d41508c378396ff8f1201d14b8094332419869b184645b","reviewed-ir": "09580082a46ad2e09db0e5244470db2efc73d9828a80c82ad50ec91e8a41165c"}};
const types="tests/fixtures/structured-types/",caller=types+"recursive-perl-package.pl",fixture=types+"recursive-perl-fixture.pl";
/**
 * Load the frozen CPAN envelope fixture and its clients.
 *
 * @param cwd - Working directory of the source checkout.
 */
export async function perlEnvelopeInputs(cwd)
{
	const git=(...a)=>execFileSync("git",a,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},frozen=async p=>{const b=git("show","HEAD:"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	const client={perl: await frozen(caller)},setup=await frozen(fixture),bounds={perl: await readFile(new URL("../../tests/fixtures/candidate-recursive-envelope/boundary.pl",import.meta.url))};
	sources["verifier:boundary.pl"]=sha256(bounds.perl);
	for(const f of ["Recursive.lean","lakefile.toml","lean-toolchain"])await frozen("tests/fixtures/onboarding/npm-recursive/"+f);
	for(const h of ["native-recursive-transport","native-recursive-reviewed","recursive-fixture","perl-graph-packages","checked-record-perl-install","copied-fixture-install","package-set"])
		await frozen("tests/helpers/"+h+".mjs");
	for(const f of ["tests/perl-graph-package.test.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","scripts/build-perl-toolchains.mjs"])await frozen(f);
	const {nativeRecursiveSource}=await load("tests/helpers/native-recursive-transport.mjs"),{nativeRecursiveReviewedIr}=await load("tests/helpers/native-recursive-reviewed.mjs");
	const review=nativeRecursiveReviewedIr();assert.equal(sha256(canonicalJson(review)),envelopePins.review);checkEnvelope(review);
	sources["author:Recursive.lean"]=sha256(await nativeRecursiveSource());return {sources,client,setup,bounds,review,load};
}
/**
 * Configure the Perl envelope author project for the selected route.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param route - Selected author route.
 * @param review - Reviewed binding input.
 */
export const configurePerlEnvelope=(cwd,root,route,review)=>configureEnvelope(cwd,root,route,review,perlEnvelopeTargets);
/**
 * Validate recursive Perl results and the installed module paths.
 *
 * @param configuration - Selected Perl interpreter configuration.
 * @param result - Original installed application observations.
 * @param boundary - Expected boundary cases for the client.
 */
export function perlEnvelopeObservation(configuration,result,boundary)
{
	assert.ok(perlProofConfigs.includes(configuration));const [perl,kind]=configuration.split("-"),threaded=kind==="threaded";
	assert.deepEqual(result,{checks: threaded?213:212,exports: 18,perl,threaded,wordBits: 64,pointerBits: 64,threadRejections: Number(threaded)});
	const {api}=boundary,arch=api.split("/")[0];assert.match(arch,/^[a-z0-9][\w.-]*$/u);
	assert.deepEqual(boundary,{api: arch+"/LeanBridge/Recursive.pm",runtime: arch+"/LeanBridge/Runtime.pm",empty: 0,nested: 12,cycle: "rejected",recovered: 0});
	return {result,boundary};
}

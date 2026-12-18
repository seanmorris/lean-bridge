/** @file Public PHP witnesses for the three immutable Lean projects, independent of the Composer runner. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkDefaultSites,managedDefaultPins} from "./candidate-managed-defaults.mjs";
import {boundaryOutput,checkLiveBindings,livePins,liveRefinements} from "./candidate-managed-dependent.mjs";
import {specializedApplications} from "./candidate-specialization.mjs";
import {portableSignatureOutput} from "./candidate-specialization-portable.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";

const host="php-native",prefix="tests/fixtures/onboarding/",common=["lakefile.toml","lean-toolchain","package.json"];
export const composerSignatures={
	defaults: {
		fixture: "optional-parameters"
		, module: "Defaults"
		, files: ["Defaults.lean","LICENSE",...common]
		, package: "optionalparameters"
		, client: "optional-parameter-consumers/php.php"
		, original: "optional-parameter-php:23\n"
		, boundary: "184467440737095516160\n"+((1n<<160n)+1n)+"\n7\n"
		, reviewPin: managedDefaultPins.review
		, helpers: ["optional-parameter-fixture","optional-parameter-ir","optional-parameter-packages"]}
	, dependent: {fixture: "native-dependent-fin",module: "DependentFin",files: ["DependentFin.lean","LICENSE",...common],package: "dependentfin",client: "dependent-fin-consumers/php-native.php",original: "dependent-fin-ok:2037\n",boundary: boundaryOutput,reviewPin: livePins.review,helpers: ["managed-dependent-fin","type-corpus-reviewed-ir"]}
	, specializations: {fixture: "native-specializations",module: "Specialized",files: ["Specialized.lean",...common],package: "specialized",client: "specialization-consumers/php-native.php",original: "specialization-ok:2020\n",boundary: portableSignatureOutput,helpers: ["reviewed-native-specialization-fixture","native-specialization-install","type-corpus-reviewed-ir"]}
};
/**
 * Select Composer configuration for the signature suite.
 *
 * @param s - Signature suite configuration.
 */
export const composerSetting=s=>({[host]: {name: "example/"+s.package,version: "1.0.0"}});
export const phpSignaturePins={
	defaults: {sources: "2f09a30bf34d040b87bf587a29fc3df71976853474f9c5fca94c029e3406f890",trees: {"ordinary-source": "e753fdd9002575fad940d4c02aa9dc83d90489f1cb7ff3da688e02dce5064bbd","reviewed-ir": "0e15ebda4ed198f908069b1f4e0bd66b5742624fc39844dccec034dd444329e2"}}
	, dependent: {sources: "2f23a277d8285492fd1d55ea19ac8eb427949638d527d090a09f7c334c9e0d5c",trees: {"ordinary-source": "85c7b40d1adffb38803601e23fe134f813eb4fb8c484284fc74ed298247617d6","reviewed-ir": "59618ab2dff12bc19c02f399dfd1b13d265d54abb306c821d7a109f8b199bc41"}}
	, specializations: {sources: "51f805445339f2ef1f00f86cfe0e7c46c3b66aca07307f1c931eb3f4b8835181",trees: {"ordinary-source": "29efc1ec8bbca2cab0ec16f7cbbaa445da78a519a5d6c643189ce48a0e70685f","reviewed-ir": "87b984ac12240f6d386f5444856587e4763592487c5122304137fc30a199c4ba"}}
};
/**
 * Hash the PHP signature evidence in canonical form.
 *
 * @param v - Value to encode in canonical form.
 */
export const phpHash=v=>sha256(canonicalJson(v));
export const repairedPhpSignatureSources={
	defaults: "43083871baa1fd75cc93eaededf51a20199cf7dba685b4885cecac2c619cf122"
	, dependent: "893d3307b2f69a96c4da1aa6368088cdae3b6313041817970f2226f9a109df21"
	, specializations: "fef38400b2721635866ccd37b443eb967b3575a1527e7c49c1b096352845c259"
};
/**
 * Load the original author inputs for one signature suite.
 *
 * @param cwd - Working directory of the source checkout.
 * @param id - Identifier of the selected test suite.
 * @param product - Immutable product revision under test.
 */
export async function signatureAuthorInputs(cwd,id,product=corpusCandidate)
{
	assert.ok(Object.hasOwn(composerSignatures,id));const s=composerSignatures[id];
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const dir=prefix+s.fixture,paths=s.files.map(f=>dir+"/"+f);
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",dir).toString().trimEnd().split("\n"),paths);
	const sources={},get=async p=>{const b=git("show",product+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	for(const p of [...paths,...s.helpers.map(n=>"tests/helpers/"+n+".mjs")])await get(p);
	const [a,b]=await Promise.all(s.helpers.slice(0,2).map(n=>load("tests/helpers/"+n+".mjs")));
	const review=(a.optionalParameterReview??a.dependentFinReviewedIr??a.reviewedNativeSpecializationIr)();
	const ordinary=id==="defaults"?{exports: [...a.optionalParameterExports]}:id==="specializations"?{exports: Object.keys(b.nativeSpecializationSignatures),specializations: b.nativeSpecializations}:{};
	return {sources,load,review,ordinary,get,targets: a.optionalParameterTargets??a.dependentFinTargets??b.nativeSpecializationTargets};
}
/**
 * Collect the Composer client and package source identities.
 *
 * @param cwd - Working directory of the source checkout.
 * @param id - Identifier of the selected test suite.
 * @param product - Immutable product revision under test.
 */
export async function composerInputs(cwd,id,product=corpusCandidate)
{
	const {sources,load,review,ordinary,get,targets}=await signatureAuthorInputs(cwd,id,product),s=composerSignatures[id];
	for(const p of [...["fin-container-edge-php-closure","closed-package-zip","fin-container-edge-closure","brick-math","copied-fixture-install"].map(n=>"tests/helpers/"+n+".mjs"),"src/backends/php/brick-math.source.json"])await get(p);
	const original=await get("tests/fixtures/"+s.client),boundary=await readFile(new URL("../../tests/fixtures/candidate-php-signatures/"+id+".php",import.meta.url));
	sources["verifier:"+id+".php"]=sha256(boundary);const [target,settings]=targets[host];assert.deepEqual({[target]: settings},composerSetting(s));
	if(product===workshopPackageProduct)
	{
		// Only the helper's C/C++ install path changed. All Lean authors and PHP clients are identical.
		const helper="tests/helpers/copied-fixture-install.mjs";assert.equal(sources[helper],"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707");
		assert.equal(phpHash({...sources,[helper]: "d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5"}),phpSignaturePins[id].sources);
		assert.equal(phpHash(sources),repairedPhpSignatureSources[id]);
	}
	return {sources,load,review,ordinary,client: {[host]: original},bounds: {[host]: boundary}};
}
/**
 * Stage the chosen author route and Composer target configuration.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param id - Identifier of the selected test suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param ordinary - Original Lean export selection.
 * @param targets - Package targets selected for this project.
 */
export async function configureComposer(cwd,root,id,route,review,ordinary,targets=composerSetting(composerSignatures[id]))
{
	const s=composerSignatures[id],reviewed=route==="reviewed-ir";assert.ok(reviewed||route==="ordinary-source");await mkdir(root);
	for(const f of s.files)await copyFile(join(cwd,prefix+s.fixture,f),join(root,f),constants.COPYFILE_EXCL);
	const cfg={schemaVersion: 1,modules: [s.module],...reviewed?{}:ordinary,targets};
	await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});if(reviewed)await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});return cfg;
}
/**
 * Verify the public PHP declarations for this suite.
 *
 * @param id - Identifier of the selected test suite.
 * @param ir - Public binding IR for this author route.
 */
export function composerDeclarations(id,ir)
{
	if(id==="defaults")return checkDefaultSites(ir,ir.declarations[0].parameters[0].name);
	if(id==="dependent")return checkLiveBindings(ir);
	assert.equal(id,"specializations");return specializedApplications(ir);
}
/**
 * Check the compiled model against the staged Composer project.
 *
 * @param id - Identifier of the selected test suite.
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param load - Load a helper from the immutable product checkout.
 * @param dir - Working directory for the selected host.
 */
export async function composerModel(id,model,route,root,load,dir)
{
	if(id==="dependent")
	{const refs=Object.fromEntries(model.exports.map(e=>[e.name,e.refinements]));assert.equal(model.exports.length,2);assert.deepEqual(refs,liveRefinements);return refs;}
	if(id==="specializations")return specializedApplications(model.bindingIr);
	assert.equal(id,"defaults");checkDefaultSites(model.bindingIr,route==="ordinary-source"?"arg0":"value0");
	const {assertOptionalParameterNativeComponent,optionalParameterNativeRecordNames}=await load("tests/helpers/optional-parameter-packages.mjs");
	const contract=await assertOptionalParameterNativeComponent(root);assert.equal(contract.authenticatedDefaults,7);await mkdir(join(dir,"compiler"));
	for(const n of optionalParameterNativeRecordNames)await copyFile(join(root,"native/component",n),join(dir,"compiler",n),constants.COPYFILE_EXCL);
	return contract;
}
/**
 * Extract the installed PHP signature observations.
 *
 * @param id - Identifier of the selected test suite.
 * @param inputs - Pinned source files and tool inputs.
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 */
export function composerObservations(id,inputs,profile,client)
{
	assert.equal(profile,host);const s=composerSignatures[id];assert.match(client.archive,/^[0-9a-f]{64}$/u);
	assert.deepEqual(client.observations.map(o=>o.id),["original","boundary"]);const outputs=[];
	for(const [i,o] of client.observations.entries())
	{
		const b=(i?inputs.bounds:inputs.client)[host],out=i?s.boundary:s.original;
		assert.deepEqual([o.source,o.strict],[sha256(b),sha256(strictFinPhp(b))]);assert.deepEqual(o.cold,{weak: out,strict: out});assert.deepEqual(o.relocated,o.cold);outputs.push([o.cold,o.relocated]);
	}
	return {archive: client.archive,outputs};
}

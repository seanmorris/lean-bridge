/** @file Prepare the original callback authors and bind real repaired compiler invocations to all four delivered XS ABIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {perlCheckedKinds,perlCheckedRoutes} from "./perl-checked-original.mjs";
import {checkPerlCheckedModel,perlCheckedContracts,perlCheckedContractsHash,perlCheckedReview} from "./perl-checked-contract.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
const hash=v=>sha256(canonicalJson(v)),copied="tests/helpers/copied-fixture-install.mjs",pkgConfig="tests/helpers/pkg-config-arguments.mjs";
const reference="docs/evidence/php-wasm-entry-hosted-20261025/artifacts/0014/output/php-wasm-callback-entry-ci/callback-subtype/reviewed/api.binding-ir.json";
export const perlCheckedCodeTree="358df7d463db46b46212db9a88923221b933b0ddd9f511acf107c4eb7cac1b26";
export const perlCheckedOpenedPins={"fin-ordinary": "19c5dce6c343b1fc8a51f11618b86fa43f00ff95e8395d4bdbf0238050363d00","fin-reviewed": "ce2620d237946667d4baa7fa751e838db99570bc227c1c99c401bf5655fdd7e7","subtype-ordinary": "379a0ab6fe3406b81fa3a1ca158c04a0d031abe6add9f708ee4bef55c8211d54","subtype-reviewed": "1ca726604cdd34fe817a00ecf2d2f0fc65a6e87c5194098dba4fccb6aeaf0145"};
/**
 * Use immutable live sources, restored independent reviews and the original lock-absent author invocation.
 *
 * @param cwd - Immutable repaired compiler checkout, also the current working directory.
 */
export async function repairedPerlCheckedInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const inventory=git("ls-tree","-r","HEAD","--","src","schemas","config","tests/fixtures/onboarding/reviewed-callback-fin","tests/fixtures/onboarding/callback-subtypes","tests/fixtures/callback-fin-consumers/perl.pl","tests/fixtures/callback-subtype-consumers/perl.pl","scripts/build-perl-toolchains.mjs");assert.equal(sha256(inventory),perlCheckedCodeTree);const contracts=perlCheckedContracts(),kinds={},callers={},reviews={};for(const kind of perlCheckedKinds)
	{
		const spec=contracts[kind],files={},review=perlCheckedReview(kind);reviews[kind]=review;for(const name of Object.keys(spec.inputs))
		{
			if(name===reference)continue;const raw=await readFile(join(cwd,name));assert.deepEqual(raw,git("show",product+":"+name));files[name]=sha256(raw);assert.equal(files[name],name===copied?"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707":spec.inputs[name]);
		}assert.equal(spec.inputs[copied],"d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5");const restored={...files,[copied]: spec.inputs[copied],...kind==="subtype"?{[reference]: hash(review)}:{}};assert.deepEqual(restored,spec.inputs);const raw=await readFile(join(cwd,pkgConfig));assert.deepEqual(raw,git("show",product+":"+pkgConfig));files[pkgConfig]=sha256(raw);assert.equal(files[pkgConfig],"ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0");kinds[kind]={files,review: hash(review)};callers[kind]=await readFile(join(cwd,"tests/fixtures/callback-"+kind+"-consumers/perl.pl"));assert.equal(sha256(callers[kind]),spec.callers.perl);
	}
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),configurators={};for(const kind of perlCheckedKinds)
	{const module=await load("tests/helpers/callback-"+kind+"-fixture.mjs");configurators[kind]=module[kind==="fin"?"callbackFinConfiguration":"callbackSubtypeConfiguration"];}
	/**
	 * Prepare a fresh original author tree and configuration without running Lean or creating a dependency lock.
	 *
	 * @param kind - Fin or Subtype callback suite.
	 * @param route - Ordinary or independently reviewed author.
	 */
	async function prepare(kind,route)
	{
		assert.ok(perlCheckedKinds.includes(kind)&&perlCheckedRoutes.includes(route));const spec=contracts[kind],temporary=await mkdtemp(join(tmpdir(),"lb-perl-checked-author-"));try
		{
			const fixture="tests/fixtures/onboarding/"+(kind==="fin"?"reviewed-callback-fin":"callback-subtypes"),name=kind==="fin"?"ReviewedCallbacks":"CallbackSubtypes",projectRoot=join(temporary,"project"),configuration={...configurators[kind](route),targets: {cpan: {module: "LeanBridge::"+name,version: "1.000"}}};assert.equal(hash(configuration),spec.authors[route].configuration);await cp(join(cwd,fixture),projectRoot,{recursive: true});for(const file of ["LICENSE",name+".lean","lakefile.toml","lean-toolchain","package.json"])assert.deepEqual(await readFile(join(projectRoot,file)),git("show",product+":"+fixture+"/"+file));await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(configuration),{flag: "wx"});if(route==="reviewed")await writeFile(join(projectRoot,"api.binding-ir.json"),canonicalJson(reviews[kind]),{flag: "wx"});await assert.rejects(lstat(join(projectRoot,"lake-manifest.json")),{code: "ENOENT"});assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,spec.authors[route].tree);return {temporary,projectRoot,configuration,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(e)
		{await rm(temporary,{recursive: true});throw e;}
	}
	return {sources: {product,codeTree: perlCheckedCodeTree,contracts: perlCheckedContractsHash,kinds},callers,reviews,prepare,load};
}
/**
 * Require complete actual compiler metadata and all four explicit interpreter/XS selections for each cold build.
 *
 * @param c - Invocation captured before either private root is removed.
 * @param d - Actual configuration, model, native component, release manifest and receipt files.
 * @param opened - Independently reopened actual component/runtime archives.
 * @param roots - Already observed source/output identities across both suites and authors.
 */
export function checkPerlCheckedCapture(c,d,opened,roots)
{
	assert.ok(perlCheckedKinds.includes(c.kind)&&perlCheckedRoutes.includes(c.route)&&["first","second"].includes(c.pass));const spec=perlCheckedContracts()[c.kind],pin=spec.releases[c.route],{model,component,configuration,manifest,receipt}=d;checkPerlCheckedModel(model,c.kind,c.route);assert.deepEqual([hash(component),hash(configuration),hash(receipt)],[pin.component,pin.configuration,pin.receipt]);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual(c.perls.map(p=>p.configuration),perlProofConfigs);for(const p of c.perls)
	{
		assertCheckedRecordPerlIdentity(p.configuration,p.identity);assert.deepEqual(Object.keys(p).sort(),["configuration","command","sha256","identity"].sort());for(const h of [p.command,p.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const role of ["component","runtime"])
		{
			const variants=opened.roles[role].manifest.prebuilt.filter(v=>v.abi.api_version===p.identity.version.split(".")[1]&&v.abi.useithreads===(p.identity.useithreads??""));assert.equal(variants.length,1);for(const key of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"])assert.equal(variants[0].abi[key],p.identity[key]??"");
		}
	}assert.equal(new Set(c.perls.map(p=>p.command)).size,4);assert.equal(new Set(c.perls.map(p=>p.sha256)).size,4);assert.equal(hash(opened),perlCheckedOpenedPins[c.kind+"-"+c.route]);const expected={schemaVersion: 1,profile: "native-library-v1",ecosystem: "cpan",backend: "perl",runtimeIdentity: opened.facts.perlRuntime,glibcMinimumVersion: "2.38",packages: ["runtime","component"].map(role=>{const p=pin.original.packages[role],m=opened.roles[role].manifest;return {schemaVersion: 1,ecosystem: "cpan",backend: "perl",archive: p.archive.path.slice(9),sha256: p.archive.sha256,runtimeIdentity: m.runtimeIdentity,abiVariants: m.prebuilt.map(v=>v.abiKey),compilerAccess: false};}),component: model.component,nativeRuntimeIdentity: pin.original.runtime,bindingIrSha256: pin.original.binding,...c.route==="reviewed"?{reviewedBindingIrSha256: hashBindingIr(perlCheckedReview(c.kind))}:{},configurationSha256: pin.configuration};assert.deepEqual(manifest,expected);assert.deepEqual(c,{product,kind: c.kind,route: c.route,pass: c.pass,author: c.author,output: c.output,targets: ["cpan"],cache: {policy: "off",directory: null},lakeMode: "original-lock-absent",perls: c.perls,tree: spec.authors[c.route].tree,config: pin.configuration,review: c.route==="reviewed"?pin.review:null,model: pin.model,component: pin.component,manifest: hash(manifest),receipt: pin.receipt,opened: hash(opened),archives: Object.fromEntries(Object.entries(pin.original.packages).map(([role,p])=>[role,p.archive]))});for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused Perl checked compiler source/output");roots.add(root);}
}
/**
 * Bind actual compiler return values and written files to the real invocation, not a fabricated validation sample.
 *
 * @param options - Actual disabled-cache, four-interpreter compiler invocation.
 * @param built - Actual immutable compiler return value.
 * @param data - Actual compiler output files.
 * @param opened - Independently reopened full release bytes.
 * @param kind - Fin or Subtype callback suite.
 * @param route - Ordinary or reviewed author.
 * @param pass - First or second cold build.
 * @param perls - Actual independently probed interpreter identities and commands.
 * @param roots - Already observed private roots.
 */
export async function capturePerlCheckedBuild(options,built,data,opened,kind,route,pass,perls,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot);assert.equal(options.lakeSnapshot,undefined);assert.deepEqual(JSON.parse(options.environment.LEAN_BRIDGE_PERLS).map(p=>sha256(p)),perls.map(p=>p.command));assert.deepEqual(built,{schemaVersion: 1,project: author,output,targets: options.targets,...data.manifest});await assert.rejects(lstat(join(author,"lake-manifest.json")),{code: "ENOENT"});for(const [name,value] of [["native-release.json",data.manifest],["package-set-receipt.json",data.receipt],["native/component/model.json",data.model],["native/component/native-component.json",data.component]])assert.deepEqual(await readFile(join(output,name)),Buffer.from(canonicalJson(value)));assert.deepEqual(await readFile(join(author,"lean-bridge.exports.json")),Buffer.from(canonicalJson(data.configuration)));if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"api.binding-ir.json"))),perlCheckedContracts()[kind].releases.reviewed.review);const capture={product,kind,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,lakeMode: "original-lock-absent",perls,tree: data.model.sourceIdentity.sourceTreeSha256,config: hash(data.configuration),review: route==="reviewed"?perlCheckedContracts()[kind].releases.reviewed.review:null,model: hash(data.model),component: hash(data.component),manifest: hash(data.manifest),receipt: hash(data.receipt),opened: hash(opened),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPerlCheckedCapture(capture,data,opened,roots);return capture;
}

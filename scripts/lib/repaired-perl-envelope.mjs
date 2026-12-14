/** @file Preserve both original full Recursive authors and capture actual repaired compiler invocations on all four Perl ABIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {configurePerlEnvelope,perlEnvelopePins} from "./candidate-perl-envelope.mjs";
import {pathToFileURL} from "node:url";
import {repairedPacketSources} from "./repaired-perl-packet-builds.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkPerlEnvelopeData,perlEnvelopeContracts,perlEnvelopeContractHash,perlEnvelopeReview} from "./stock-perl-envelope.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlEnvelopeCodeTree="7dfa0f5836ea35f2832f1aed5c760244941d32e74a40e7576008def6ce5e9dc3";
export const perlEnvelopeRepairedFiles="084683e13932e8113c1f012e0469885d3965a94f3a3818fa85aafe90a57bee40";
export const perlEnvelopeRoutes=["ordinary-source","reviewed-ir"];
/**
 * Read immutable actual sources and restore the original independently authored review; prepare trees without running Lean.
 *
 * @param cwd - Actual immutable repaired checkout and current directory.
 */
export async function repairedPerlEnvelopeInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd}),contracts=perlEnvelopeContracts(),load=p=>import(pathToFileURL(join(cwd,p)));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);assert.equal(sha256(git("ls-tree","-r","HEAD","--","src","schemas","config","tests/fixtures/onboarding/npm-recursive","tests/fixtures/structured-types/recursive-perl-package.pl","tests/fixtures/structured-types/recursive-perl-fixture.pl","scripts/build-perl-toolchains.mjs")),perlEnvelopeCodeTree);const expected=repairedPacketSources(contracts.sources),files={};for(const [name,wanted]of Object.entries(expected))
	{
		if(name.startsWith("author:")||name.startsWith("verifier:"))continue;const raw=git("show","HEAD:"+name);assert.deepEqual(await readFile(join(cwd,name)),raw);assert.equal(sha256(raw),wanted);files[name]=sha256(raw);
	}const {nativeRecursiveSource}=await load("tests/helpers/native-recursive-transport.mjs"),{nativeRecursiveReviewedIr}=await load("tests/helpers/native-recursive-reviewed.mjs"),review=nativeRecursiveReviewedIr();files["author:Recursive.lean"]=sha256(await nativeRecursiveSource());files["verifier:boundary.pl"]=sha256(await readFile(new URL("../../tests/fixtures/candidate-recursive-envelope/boundary.pl",import.meta.url)));assert.deepEqual(files,expected);assert.equal(hash(files),perlEnvelopeRepairedFiles);assert.deepEqual(review,perlEnvelopeReview());assert.equal(hash(review),perlEnvelopePins.review);const inputs={load,review,sources: files},{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	/**
	 * Preserve all eighteen exports, nested refinements, per-site constructors and the original lock-absent authoring mode.
	 *
	 * @param route - Ordinary or independently reviewed author.
	 */
	async function prepare(route)
	{
		assert.ok(perlEnvelopeRoutes.includes(route));const temporary=await mkdtemp(join(tmpdir(),"lb-envelope-author-"));try
		{
			const projectRoot=join(temporary,"project"),configuration=await configurePerlEnvelope(cwd,projectRoot,route,inputs.review),pin=contracts.releases[route];assert.equal(hash(configuration),pin.configuration);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);await assert.rejects(lstat(join(projectRoot,"lake-manifest.json")),{code: "ENOENT"});return {temporary,projectRoot,configuration,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(e)
		{await rm(temporary,{recursive: true});throw e;}
	}
	return {...inputs,sources: {product,codeTree: perlEnvelopeCodeTree,contracts: perlEnvelopeContractHash,files: inputs.sources,review: contracts.review},prepare};
}
/**
 * Validate actual complete compiler output plus every selected interpreter/compiled ABI and unique source/output root.
 *
 * @param c - Actual invocation captured before private cleanup.
 * @param data - Actual full model, component, config, receipt and returned manifest.
 * @param opened - Independently reopened exact CPAN distributions.
 * @param roots - Previously used private source/output identities.
 */
export function checkPerlEnvelopeCapture(c,data,opened,roots)
{
	assert.ok(perlEnvelopeRoutes.includes(c.route)&&["first","second"].includes(c.pass));const pin=checkPerlEnvelopeData(data,c.route),contracts=perlEnvelopeContracts(),{manifest}=data;assert.deepEqual(c.perls.map(p=>p.configuration),perlProofConfigs);for(const p of c.perls)
	{
		assertCheckedRecordPerlIdentity(p.configuration,p.identity);assert.deepEqual(Object.keys(p).sort(),["command","configuration","identity","sha256"]);for(const h of [p.command,p.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const role of ["component","runtime"])
		{
			const variants=opened.roles[role].manifest.prebuilt.filter(v=>v.abi.api_version===p.identity.version.split(".")[1]&&v.abi.useithreads===(p.identity.useithreads??""));assert.equal(variants.length,1);for(const key of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"])assert.equal(variants[0].abi[key],p.identity[key]??"");
		}
	}assert.equal(new Set(c.perls.map(p=>p.command)).size,4);assert.equal(new Set(c.perls.map(p=>p.sha256)).size,4);assert.deepEqual(manifest,{schemaVersion: 1,profile: "native-library-v1",ecosystem: "cpan",backend: "perl",runtimeIdentity: pin.perlRuntime,glibcMinimumVersion: "2.38",packages: ["runtime","component"].map(role=>({schemaVersion: 1,ecosystem: "cpan",backend: "perl",archive: pin.archives[role].path.slice(9),sha256: pin.archives[role].sha256,runtimeIdentity: pin.perlRuntime,abiVariants: opened.roles[role].manifest.prebuilt.map(v=>v.abiKey),compilerAccess: false})),component: data.model.component,nativeRuntimeIdentity: pin.nativeRuntime,bindingIrSha256: pin.binding,...c.route==="reviewed-ir"?{reviewedBindingIrSha256: hashBindingIr(data.review)}:{},configurationSha256: pin.configuration});assert.deepEqual(c,{product,route: c.route,pass: c.pass,author: c.author,output: c.output,targets: ["cpan"],cache: {policy: "off",directory: null},lakeMode: "original-lock-absent",perls: c.perls,tree: pin.tree,config: pin.configuration,review: c.route==="reviewed-ir"?contracts.review:null,model: pin.model,component: pin.component,manifest: hash(manifest),receipt: pin.receipt,opened: hash(opened),archives: pin.archives});for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused recursive Envelope compiler source/output");roots.add(root);}
}
/**
 * Join the actual compiler call, return value and written metadata before either private directory is removed.
 *
 * @param options - Actual disabled-cache compiler invocation and explicit four-Perl selection.
 * @param built - Actual compiler return value.
 * @param data - Actual written full compiler metadata.
 * @param opened - Independently reopened complete package pair.
 * @param route - Original ordinary or reviewed author.
 * @param pass - First or second independent cold build.
 * @param perls - Four actual version/threading probes and executable identities.
 * @param roots - Previously used source/output roots.
 */
export async function capturePerlEnvelopeBuild(options,built,data,opened,route,pass,perls,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot);assert.equal(options.lakeSnapshot,undefined);assert.deepEqual(JSON.parse(options.environment.LEAN_BRIDGE_PERLS).map(p=>sha256(p)),perls.map(p=>p.command));assert.deepEqual(built,{schemaVersion: 1,project: author,output,targets: options.targets,...data.manifest});await assert.rejects(lstat(join(author,"lake-manifest.json")),{code: "ENOENT"});for(const [name,value] of [["native-release.json",data.manifest],["package-set-receipt.json",data.receipt],["native/component/model.json",data.model],["native/component/native-component.json",data.component]])assert.deepEqual(await readFile(join(output,name)),Buffer.from(canonicalJson(value)));assert.deepEqual(await readFile(join(author,"lean-bridge.exports.json")),Buffer.from(canonicalJson(data.configuration)));if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"api.binding-ir.json"))),perlEnvelopeContracts().review);const pin=perlEnvelopeContracts().releases[route],c={product,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,lakeMode: "original-lock-absent",perls,tree: pin.tree,config: hash(data.configuration),review: route==="reviewed-ir"?perlEnvelopeContracts().review:null,model: hash(data.model),component: hash(data.component),manifest: hash(data.manifest),receipt: hash(data.receipt),opened: hash(opened),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPerlEnvelopeCapture(c,data,opened,roots);return c;
}

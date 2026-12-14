/** @file Preserve both original full StructuralSubtypes authors and capture actual repaired compiler invocations on all four Perl ABIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {configureSubtype,subtypeInputs} from "./candidate-direct-subtype.mjs";
import {perlSubtypeHosts,perlSubtypeSettings} from "./candidate-perl-direct-subtype.mjs";
import {repairedPacketSources} from "./repaired-perl-packet-builds.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkPerlDirectSubtypeData,perlDirectSubtypeContracts,perlDirectSubtypeContractHash,perlDirectSubtypeReview} from "./stock-perl-direct-subtype.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlDirectSubtypeCodeTree="b724ec4bc4a3ea61277e6316c38ef5250980e6d0e3541e1bf33e5a2142748485";
export const perlDirectSubtypeRepairedFiles="5cdee9409c7f22389244074aa28cd8b2c93ac8ab56bb56e0bf3ce9ef23119923";
export const perlDirectSubtypeRoutes=["ordinary-source","reviewed-ir"];
/**
 * Read immutable actual sources and restore the original independently authored review; prepare trees without running Lean.
 *
 * @param cwd - Actual immutable repaired checkout and current directory.
 */
export async function repairedPerlDirectSubtypeInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd}),contracts=perlDirectSubtypeContracts();assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);assert.equal(sha256(git("ls-tree","-r","HEAD","--","src","schemas","config","tests/fixtures/onboarding/structural-subtypes","tests/fixtures/structural-subtype-consumers/perl.pl","scripts/build-perl-toolchains.mjs")),perlDirectSubtypeCodeTree);const inputs=await subtypeInputs(cwd,perlSubtypeHosts,["structural-subtype-perl-fixture","checked-record-perl-install","perl-relocated-consumer","pkg-config-arguments"],product);assert.equal(hash(inputs.sources),perlDirectSubtypeRepairedFiles);assert.deepEqual(inputs.sources,repairedPacketSources(contracts.sources));assert.deepEqual(inputs.review,perlDirectSubtypeReview());const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");
	/**
	 * Preserve all twelve exports, nested refinements, per-site constructors and the original lock-absent authoring mode.
	 *
	 * @param route - Ordinary or independently reviewed author.
	 */
	async function prepare(route)
	{
		assert.ok(perlDirectSubtypeRoutes.includes(route));const temporary=await mkdtemp(join(tmpdir(),"lb-direct-subtype-author-"));try
		{
			const projectRoot=join(temporary,"project"),configuration=await configureSubtype(cwd,projectRoot,route,inputs.review,perlSubtypeSettings),pin=contracts.releases[route];assert.equal(hash(configuration),pin.configuration);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);await assert.rejects(lstat(join(projectRoot,"lake-manifest.json")),{code: "ENOENT"});return {temporary,projectRoot,configuration,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(e)
		{await rm(temporary,{recursive: true});throw e;}
	}
	return {...inputs,sources: {product,codeTree: perlDirectSubtypeCodeTree,contracts: perlDirectSubtypeContractHash,files: inputs.sources,review: contracts.review},prepare};
}
/**
 * Validate actual complete compiler output plus every selected interpreter/compiled ABI and unique source/output root.
 *
 * @param c - Actual invocation captured before private cleanup.
 * @param data - Actual full model, component, config, receipt and returned manifest.
 * @param opened - Independently reopened exact CPAN distributions.
 * @param roots - Previously used private source/output identities.
 */
export function checkPerlDirectSubtypeCapture(c,data,opened,roots)
{
	assert.ok(perlDirectSubtypeRoutes.includes(c.route)&&["first","second"].includes(c.pass));const pin=checkPerlDirectSubtypeData(data,c.route),contracts=perlDirectSubtypeContracts(),{manifest}=data;assert.deepEqual(c.perls.map(p=>p.configuration),perlProofConfigs);for(const p of c.perls)
	{
		assertCheckedRecordPerlIdentity(p.configuration,p.identity);assert.deepEqual(Object.keys(p).sort(),["command","configuration","identity","sha256"]);for(const h of [p.command,p.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const role of ["component","runtime"])
		{
			const variants=opened.roles[role].manifest.prebuilt.filter(v=>v.abi.api_version===p.identity.version.split(".")[1]&&v.abi.useithreads===(p.identity.useithreads??""));assert.equal(variants.length,1);for(const key of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"])assert.equal(variants[0].abi[key],p.identity[key]??"");
		}
	}assert.equal(new Set(c.perls.map(p=>p.command)).size,4);assert.equal(new Set(c.perls.map(p=>p.sha256)).size,4);assert.deepEqual(manifest,{schemaVersion: 1,profile: "native-library-v1",ecosystem: "cpan",backend: "perl",runtimeIdentity: pin.perlRuntime,glibcMinimumVersion: "2.38",packages: ["runtime","component"].map(role=>({schemaVersion: 1,ecosystem: "cpan",backend: "perl",archive: pin.archives[role].path.slice(9),sha256: pin.archives[role].sha256,runtimeIdentity: pin.perlRuntime,abiVariants: opened.roles[role].manifest.prebuilt.map(v=>v.abiKey),compilerAccess: false})),component: data.model.component,nativeRuntimeIdentity: pin.nativeRuntime,bindingIrSha256: pin.binding,...c.route==="reviewed-ir"?{reviewedBindingIrSha256: hashBindingIr(data.review)}:{},configurationSha256: pin.configuration});assert.deepEqual(c,{product,route: c.route,pass: c.pass,author: c.author,output: c.output,targets: ["cpan"],cache: {policy: "off",directory: null},lakeMode: "original-lock-absent",perls: c.perls,tree: pin.tree,config: pin.configuration,review: c.route==="reviewed-ir"?contracts.review:null,model: pin.model,component: pin.component,manifest: hash(manifest),receipt: pin.receipt,opened: hash(opened),archives: pin.archives});for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused direct Subtype compiler source/output");roots.add(root);}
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
export async function capturePerlDirectSubtypeBuild(options,built,data,opened,route,pass,perls,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot);assert.equal(options.lakeSnapshot,undefined);assert.deepEqual(JSON.parse(options.environment.LEAN_BRIDGE_PERLS).map(p=>sha256(p)),perls.map(p=>p.command));assert.deepEqual(built,{schemaVersion: 1,project: author,output,targets: options.targets,...data.manifest});await assert.rejects(lstat(join(author,"lake-manifest.json")),{code: "ENOENT"});for(const [name,value] of [["native-release.json",data.manifest],["package-set-receipt.json",data.receipt],["native/component/model.json",data.model],["native/component/native-component.json",data.component]])assert.deepEqual(await readFile(join(output,name)),Buffer.from(canonicalJson(value)));assert.deepEqual(await readFile(join(author,"lean-bridge.exports.json")),Buffer.from(canonicalJson(data.configuration)));if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"api.binding-ir.json"))),perlDirectSubtypeContracts().review);const pin=perlDirectSubtypeContracts().releases[route],c={product,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,lakeMode: "original-lock-absent",perls,tree: pin.tree,config: hash(data.configuration),review: route==="reviewed-ir"?perlDirectSubtypeContracts().review:null,model: hash(data.model),component: hash(data.component),manifest: hash(data.manifest),receipt: hash(data.receipt),opened: hash(opened),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPerlDirectSubtypeCapture(c,data,opened,roots);return c;
}

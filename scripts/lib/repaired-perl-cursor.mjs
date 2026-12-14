/** @file Preserve the complete Perl leased-iterator authors and capture actual uncached compiler calls on four real ABIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {dialsInputs,dialsRoutes as routes,perlDialsReviewSha} from "./candidate-dials.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {perlCursorContracts,perlCursorContractsHash,checkStockPerlCursorData} from "./stock-perl-cursor.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlCursorCodeTree="0c635a32a6db170ab309ceb09c24d326a87f95e0437c2c4a019265d086d2f08a";
export const perlCursorSourceRecipe="988aa06c05505c9891e55cb3a9f794bc547560451b6b8fe8822fcc596d4f238d";
/**
 * Read actual immutable sources and reconstruct both full source/dependency snapshots without running Lean.
 *
 * @param cwd - Clean immutable repaired checkout, also the actual current directory.
 */
export async function repairedPerlCursorInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const inputs=await dialsInputs(cwd,"cpan",product),contracts=perlCursorContracts();assertRepairedDialsSources(inputs.sources,"12553d35d6794c527c8db4e3438d85dedc34d55b6c1b92ee1e5e0eb587e14bd4");assert.equal(hash(inputs.sources),"61e51ada9a73bb1e39d1f70cf31e0890ab9781a5195fe7da93c8911506577466");assert.equal(sha256(execFileSync("git",["ls-tree","-r","HEAD","--","src","schemas","config","tests/helpers","tests/fixtures/native-immediate-cursor","scripts/build-perl-toolchains.mjs","LICENSE"],{cwd})),perlCursorCodeTree);const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");
	/**
	 * Keep all four protocols, including the leased Ticket step-error payload, with a real forwarded dependency snapshot.
	 *
	 * @param route - Original ordinary or independently reviewed author.
	 */
	async function prepare(route)
	{
		assert.ok(routes.includes(route));const temporary=await mkdtemp(join(tmpdir(),"lb-perl-cursor-author-"));try
		{
			const projectRoot=join(temporary,"author"),configuration=await inputs.configure(projectRoot,route,route==="reviewed-ir"?inputs.independentReview:undefined),pin=contracts.metadata[route],fact=contracts.facts[route];assert.equal(hash(configuration),pin.configuration);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,fact.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {temporary,projectRoot,configuration,lakeSnapshot,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(error)
		{await rm(temporary,{recursive: true});throw error;}
	}
	return {...inputs,prepare,sources: {product,codeTree: perlCursorCodeTree,contracts: perlCursorContractsHash,files: inputs.sources,review: perlDialsReviewSha}};
}
/**
 * Check the complete actual compiler outputs, explicitly selected interpreters and all disjoint cold source/output roots.
 *
 * @param c - Actual compiler invocation capture.
 * @param data - Complete actual compiler/native metadata and returned manifest.
 * @param opened - Independently reopened exact component/runtime archives.
 * @param roots - Previously used private compiler source/output identities.
 */
export function checkPerlCursorCapture(c,data,opened,roots)
{
	assert.ok(routes.includes(c.route)&&["first","second"].includes(c.pass));const contracts=perlCursorContracts(),pin=checkStockPerlCursorData(data,c.route),fact=contracts.facts[c.route],{manifest}=data;assert.equal(hash(opened),pin.opened);assert.deepEqual(manifest,{schemaVersion: 1,profile: "native-perl-io-v1",component: data.api.component,packages: data.receipt.packages,configurationSha256: pin.configuration,nativeRuntimeIdentity: data.receipt.profiles[0].runtimeIdentity,bindingIrSha256: fact.binding,...c.route==="reviewed-ir"?{reviewedBindingIrSha256: fact.binding}:{}});assert.deepEqual(c.perls.map(p=>p.configuration),perlProofConfigs);for(const p of c.perls)
	{
		assertCheckedRecordPerlIdentity(p.configuration,p.identity);assert.deepEqual(Object.keys(p).sort(),["command","configuration","identity","sha256"]);for(const h of [p.command,p.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const role of ["component","runtime"])
		{
			const variants=opened.roles[role].manifest.prebuilt.filter(v=>v.abi.api_version===p.identity.version.split(".")[1]&&v.abi.useithreads===(p.identity.useithreads??""));assert.equal(variants.length,1);for(const key of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"])assert.equal(variants[0].abi[key],p.identity[key]??"");
		}
	}assert.equal(new Set(c.perls.map(p=>p.command)).size,4);assert.equal(new Set(c.perls.map(p=>p.sha256)).size,4);assert.deepEqual(c,{product,route: c.route,pass: c.pass,author: c.author,output: c.output,targets: ["cpan"],cache: {policy: "off",directory: null},perls: c.perls,tree: fact.tree,snapshot: pin.snapshot,review: c.route==="reviewed-ir"?perlDialsReviewSha:null,config: pin.configuration,manifest: hash(manifest),data: pin.data,binding: fact.binding,elaboration: pin.evidence,receipt: pin.receipt,opened: pin.opened,archives: Object.fromEntries(Object.entries(fact.packs).map(([role,v])=>[role,v.artifact]))});for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused Perl iterator compiler root");roots.add(root);}
}
/**
 * Authenticate the actual returned manifest, every written compiler file and the real forwarded Lake capture before private cleanup.
 *
 * @param options - Actual uncached compiler invocation with all four Perl commands.
 * @param built - Actual compiler return value.
 * @param data - Actual complete on-disk compiler/native metadata.
 * @param opened - Independently reopened exact archives.
 * @param route - Original ordinary or independently reviewed author.
 * @param pass - First or second independent cold build.
 * @param perls - Actual four-version/threading interpreter probes.
 * @param roots - Previously used compiler source/output roots.
 */
export async function capturePerlCursorBuild(options,built,data,opened,route,pass,perls,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),contracts=perlCursorContracts(),pin=contracts.metadata[route],fact=contracts.facts[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(JSON.parse(options.environment.LEAN_BRIDGE_PERLS).map(p=>sha256(p)),perls.map(p=>p.command));assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});for(const [path,value]of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.api],[join(output,"host-export-evidence.json"),data.evidence]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"dials.binding-ir.json"))),perlDialsReviewSha);const c={product,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,perls,tree: fact.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed-ir"?perlDialsReviewSha:null,config: hash(data.configuration),manifest: hash(data.manifest),data: hash({configuration: data.configuration,receipt: data.receipt,api: data.api,evidence: data.evidence,component: data.component}),binding: fact.binding,elaboration: hash(data.evidence),receipt: hash(data.receipt),opened: hash(opened),archives: Object.fromEntries(Object.entries(fact.packs).map(([role,v])=>[role,v.artifact]))};checkPerlCursorCapture(c,data,opened,roots);return c;
}

/** @file Reconstruct full Perl host-field authors, capture real Lake inputs and enforce actual immutable repaired compiler sources. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {perlPairInputs} from "./perl-pair-inputs.mjs";
import {perlPairContracts,perlPairContractsHash,checkStockPerlPairData} from "./stock-perl-pair.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {pairRoutes} from "./candidate-perl-pair-replay.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlPairCodeTree="47885a8952fceb48c0794ed2035ad35aba6ef4be000b3faccebe8522211b25b6";
export const perlPairSourceRecipe="f24117a91fa79f61abc9386a766ed1e0b57b80a018364775e2b697b4fe4a402e";
export const perlPairOpenedPins={"ordinary-source": "a28947dda0454b865e805c95cfedd5ad5f2dec516de1a84bf99e8b5e98ff4ad8","reviewed-ir": "14b3df7edcab8bd0aeffa79da7951889145b9af1abe20147aa21592b7b8eb302",peer: "38c00b4abf636ddeff68f5a545f66f754f128e5509c708f013bf94abbbb9d319"};
export const perlPairRefusalPins={review: "93678984906ca791753d5336a5c6cda2d984ee5ceefbea5ec9024227cfb6b4db",tree: "0c5f23f56ed9cdca6afab2c7de8ee35f242753e7c6a61402fa31e269bf0b54d2",snapshot: "1e6077286e6c8af6b62220a5714518ef6da74e7131e50ed7dbb7f28c78b6c57b"};
/**
 * Preserve all source/review choices and prepare actual dependency captures without compiling Lean.
 *
 * @param cwd - Immutable repaired checkout, also the actual current directory.
 */
export async function repairedPerlPairInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd}),contracts=perlPairContracts(),inputs=await perlPairInputs(cwd,product,contracts);assert.equal(sha256(git("ls-tree","-r","HEAD","--","src","schemas","config","tests/helpers","tests/fixtures/perl-host-project","tests/fixtures/perl-host-record","tests/fixtures/dotnet-host-record/Workshop.lean","tests/fixtures/rust-host-record/Inspector.lean","scripts/build-perl-toolchains.mjs","LICENSE")),perlPairCodeTree);const {prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs"),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");
	/**
	 * Forward the real original source/dependency snapshot, not just a matching hash in a report.
	 *
	 * @param route - Original Gauge author or Inspector peer.
	 */
	async function prepare(route)
	{
		const p=await inputs.prepare(route);try
		{
			const snapshot=await prepareLakeDependencySnapshot({projectRoot: p.projectRoot,includeProject: true,allowMissingLock: true});assert.equal(snapshot.sha256,contracts.metadata[route].snapshot);assert.equal(hash(p.configuration),contracts.metadata[route].configuration);return {...p,lakeSnapshot: snapshot};
		}catch(error)
		{await p.cleanup();throw error;}
	}
	/** Independently recapture the deliberately reordered review so its refusal cannot be a stale-snapshot error. */
	async function prepareReordered()
	{
		const p=await prepare("reviewed-ir");try
		{
			const bad=structuredClone(inputs.review);bad.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();const source=canonicalJson(bad);await writeFile(join(p.projectRoot,"public.binding-ir.json"),source);const tree=(await inspectLeanProject(p.projectRoot)).sourceTreeSha256,lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot: p.projectRoot,includeProject: true,allowMissingLock: true});assert.notEqual(tree,contracts.facts["reviewed-ir"].tree);assert.notEqual(lakeSnapshot.sha256,p.lakeSnapshot.sha256);assert.deepEqual(await readFile(join(p.projectRoot,"public.binding-ir.json")),Buffer.from(source));return {...p,lakeSnapshot,tree,review: sha256(source)};
		}catch(error)
		{await p.cleanup();throw error;}
	}
	return {...inputs,prepare,prepareReordered,sources: {product,codeTree: perlPairCodeTree,contracts: perlPairContractsHash,files: inputs.sources,review: contracts.sourceFiles["verifier:Gauge.binding-ir.json"]}};
}

/**
 * Validate complete actual compiler output, selected interpreters and disjoint cold source/output roots.
 *
 * @param c - Actual invocation capture.
 * @param data - Full compiler files and archived native metadata.
 * @param opened - Independently reopened complete CPAN package pair for this author.
 * @param roots - Every already used private source/output identity.
 */
export function checkPerlPairCapture(c,data,opened,roots)
{
	const contracts=perlPairContracts(),pin=checkStockPerlPairData(data,c.route),fact=contracts.facts[c.route],{manifest}=data;assert.ok(pairRoutes.includes(c.route)&&["first","second"].includes(c.pass));assert.equal(hash(opened),perlPairOpenedPins[c.route]);assert.deepEqual(manifest,{schemaVersion: 1,profile: "native-perl-host-v1",component: data.api.component,packages: data.receipt.packages,configurationSha256: pin.configuration,nativeRuntimeIdentity: fact.packs.component.native,bindingIrSha256: fact.binding,...c.route==="reviewed-ir"?{reviewedBindingIrSha256: fact.binding}:{}});assert.deepEqual(c.perls.map(p=>p.configuration),perlProofConfigs);for(const p of c.perls)
	{
		assertCheckedRecordPerlIdentity(p.configuration,p.identity);assert.deepEqual(Object.keys(p).sort(),["command","configuration","identity","sha256"]);for(const h of [p.command,p.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const role of ["component","runtime"])
		{
			const variants=opened.roles[role].manifest.prebuilt.filter(v=>v.abi.api_version===p.identity.version.split(".")[1]&&v.abi.useithreads===(p.identity.useithreads??""));assert.equal(variants.length,1);for(const key of ["archname","useithreads","usemultiplicity","ivsize","ptrsize"])assert.equal(variants[0].abi[key],p.identity[key]??"");
		}
	}assert.equal(new Set(c.perls.map(p=>p.command)).size,4);assert.equal(new Set(c.perls.map(p=>p.sha256)).size,4);assert.deepEqual(c,{product,route: c.route,pass: c.pass,author: c.author,output: c.output,targets: ["cpan"],cache: {policy: "off",directory: null},perls: c.perls,tree: fact.tree,snapshot: pin.snapshot,review: c.route==="reviewed-ir"?contracts.sourceFiles["verifier:Gauge.binding-ir.json"]:null,config: pin.configuration,manifest: hash(manifest),data: pin.data,binding: fact.binding,elaboration: pin.evidence,receipt: pin.receipt,opened: hash(opened),archives: Object.fromEntries(Object.entries(fact.packs).map(([role,v])=>[role,v.artifact]))});for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused Perl host-field compiler root");roots.add(root);}
}
/**
 * Bind the actual compiler return and all written files to the exact forwarded Lake capture and selected Perl ABIs.
 *
 * @param options - Actual uncached compiler invocation.
 * @param built - Actual compiler return value.
 * @param data - Actual complete compiler/archive metadata before private cleanup.
 * @param opened - Independently reopened actual package pair.
 * @param route - Original Gauge author or Inspector peer.
 * @param pass - First or second independent build.
 * @param perls - Actual selected four-interpreter observations.
 * @param roots - Already used source/output identities.
 */
export async function capturePerlPairBuild(options,built,data,opened,route,pass,perls,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),contracts=perlPairContracts(),pin=contracts.metadata[route],fact=contracts.facts[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(JSON.parse(options.environment.LEAN_BRIDGE_PERLS).map(p=>sha256(p)),perls.map(p=>p.command));assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});for(const [path,value]of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.api],[join(output,"host-export-evidence.json"),data.evidence]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));assert.equal(sha256(await readFile(join(author,"lean-bridge.hosts.json"))),data.evidence.hostImportsSourceSha256);if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"public.binding-ir.json"))),contracts.sourceFiles["verifier:Gauge.binding-ir.json"]);const c={product,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,perls,tree: fact.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed-ir"?contracts.sourceFiles["verifier:Gauge.binding-ir.json"]:null,config: hash(data.configuration),manifest: hash(data.manifest),data: hash({configuration: data.configuration,receipt: data.receipt,api: data.api,evidence: data.evidence,component: data.component}),binding: hostPublicHash(data.api),elaboration: hash(data.evidence),receipt: hash(data.receipt),opened: hash(opened),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPerlPairCapture(c,data,opened,roots);return c;
}
/**
 * Require a genuine reordered-field semantic refusal with a freshly recaptured source/dependency snapshot and no published release.
 *
 * @param r - Actual failure and source/output observations.
 * @param roots - Already used cold compiler source/output identities.
 */
export function checkPerlPairRefusal(r,roots)
{
	assert.deepEqual(r,{product,route: "reviewed-ir",author: r.author,output: r.output,targets: ["cpan"],cache: {policy: "off",directory: null},...perlPairRefusalPins,error: {name: "CanonicalBuildError",code: "host-export-contract-mismatch",message: "Reviewed API differs from compiled host exports, effects, ownership, or import identity"},noRelease: true});for(const root of [r.author,r.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused reordered Perl review compiler root");roots.add(root);}
}

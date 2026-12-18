/** @file Pin Ruby's archived iterator contract and capture actual cold native-IO compiler invocations. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsRoutes} from "./candidate-dials.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
const hash=v=>sha256(canonicalJson(v));
export const rubyDialsPins={
	sources: "3a26b8a966bce2a32baea7c5cc1529bf47cb299cabf8c8757c0348b32b6cf725"
	, controlSources: "7df7364557063066922db1fac28813f4d93c15082a4e438da5b51638f21dfa28"
	, review: "b26cf57c3b128a499fc8fa091faa4f62a968110882f133f861ad06e1609ca40e"
	, "ordinary-source": {
		tree: "a87cecf8fae6d24dff2f17cd1ff2f1d984dce9eff8a45f82795443f9caf70298"
		, config: "1604b63176a2401f3cd39d7f9204be637267ab33ed6b81eda4d8f88742eb6dba"
		, snapshot: "5a6b7a0a33b1f923dea1a458027ebc97ba1d3bb2e3be13864371e57a80269351"
		, receipt: "3680e1eb4395a559407d93bb794d6e6a7b85a80164dc4d0d26d0883f13939a22"
		, elaboration: "539257cf1fe95e5942e847c2a8af8ae3e3c5cef634eaf6117ddf32168b623ed2"
		, archive: "3d63a74524d1f9f301b79ce87274d9f32d40a4f8612a6f60e226ccd853e3969b"
		, opened: "095acfacbc9ed7f91b588ceab3fcec02341006e478d65b2f00ae900634711299"
	}
	, "reviewed-ir": {
		tree: "40ff07e33b10a3f3f1f6d810fc1c4584cdef939cde22f86aa23b6ad30f067812"
		, config: "f9c408813404c06bb4d8328bf1bfc8a893c25d10ded15025029aae2f4de659fc"
		, snapshot: "0c9dd2b65efbaeab9a76917005f8dc1e8768e3026ccfffaa59a8f74521ae82c1"
		, receipt: "9a36ff4bc03f457e05d9191f64abc5fde2f7ab9bfabc14d1984caa21e6cf987a"
		, elaboration: "abcf2504293886fd1fc941058f11449e957d6246b0944809be2f2b3c95e0b425"
		, archive: "69801279bb2a8c5465142cf8134b50dbbb5c8b7ea783e73f47282cbe9ec9fb27"
		, opened: "adcfbbd30ea01adfd4ca7402d9195b66600c23f9744e518fcf91d6ac00ba78a2"
	}
};
/**
 * Prepare the original selections with an independently archived review and real Lake capture.
 *
 * @param cwd - Clean immutable source checkout.
 * @param revision - Original control or repaired compiler revision.
 */
export async function repairedRubyDialsInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));const inputs=await dialsInputs(cwd,"rubygems",revision);
	if(revision===product)
	{assertRepairedDialsSources(inputs.sources,rubyDialsPins.controlSources);assert.equal(hash(inputs.sources),rubyDialsPins.sources);}
	else assert.equal(hash(inputs.sources),rubyDialsPins.controlSources);
	const raw=await readFile(new URL("../../tests/fixtures/candidate-ruby-immediate/Dials.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),rubyDialsPins.review);dialsSites(review,"rubygems");
	const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");
	const prepare=async route=>{
		assert.ok(dialsRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-ruby-dials-source-")),projectRoot=join(directory,"source"),pin=rubyDialsPins[route];
		try
		{
			const configuration=await inputs.configure(projectRoot,route,route==="reviewed-ir"?review:undefined);assert.equal(hash(configuration),pin.config);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);
			const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {directory,projectRoot,configuration,lakeSnapshot};
		}catch(e)
		{await rm(directory,{recursive: true});throw e;}
	};
	return {...inputs,review,prepare};
}
/**
 * Forward the real verified source snapshot with all compiler caches disabled.
 *
 * @param prepared - Captured original source and selection.
 * @param route - Ordinary source or independent reviewed IR.
 * @param outputRoot - Fresh compiler output directory.
 */
export function rubyDialsBuildOptions(prepared,route,outputRoot)
{
	assert.ok(dialsRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,rubyDialsPins[route].snapshot);return {projectRoot: prepared.projectRoot,outputRoot,targets: ["rubygems"],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Check the exact profile, complete compiler outputs and non-overlapping build roots.
 *
 * @param c - Actual invocation capture.
 * @param d - Actual canonical compiler files.
 * @param roots - Previously used author/output identities.
 */
export function checkRubyDialsCapture(c,d,roots)
{
	const {route,pass}=c,pin=rubyDialsPins[route];assert.ok(dialsRoutes.includes(route)&&["first","second"].includes(pass));const {configuration,manifest,receipt,ir,elaboration: ev}=d,[p]=receipt.packages,binding=hashBindingIr(ir),review=route==="reviewed-ir"?rubyDialsPins.review:null;
	assert.deepEqual([hash(configuration),hash(receipt),hash(ir),hash(ev)],[pin.config,pin.receipt,rubyDialsPins.review,pin.elaboration]);dialsSites(ir,"rubygems");assert.equal(receipt.packages.length,1);
	assert.deepEqual([p.name,p.version,p.target,p.ecosystem,p.profile,p.role,p.runtimeDelivery,p.requires,p.artifacts.length],["dials","1.0.0","rubygems","rubygems","native-ruby-io-v1","component","embedded",[],1]);assert.equal(p.artifacts[0].sha256,pin.archive);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: p.profile,component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});
	assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: p.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);
	assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);
	assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],[true,[],[],[]]);
	assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["rubygems"],tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(manifest),binding,receipt: pin.receipt,elaboration: pin.elaboration,archives: p.artifacts});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Ruby Dials compiler root");roots.add(id);}
}
/**
 * Read the actual return and files before removing the compiler source and output directories.
 *
 * @param options - Real invocation passed to the immutable compiler.
 * @param built - Its actual return value.
 * @param data - Fresh files read from that invocation.
 * @param route - Independently selected author route.
 * @param pass - First or second cold build.
 * @param roots - Previously recorded compiler directories.
 */
export async function captureRubyDialsBuild(options,built,data,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=rubyDialsPins[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["rubygems"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});
	for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));
	if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"dials.binding-ir.json"))),rubyDialsPins.review);
	const capture={product,route,pass,author: sha256(author),output: sha256(output),cache: options.cache,targets: options.targets,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed-ir"?rubyDialsPins.review:null,config: hash(data.configuration),manifest: hash(data.manifest),binding: hashBindingIr(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: data.receipt.packages[0].artifacts};checkRubyDialsCapture(capture,data,roots);return capture;
}

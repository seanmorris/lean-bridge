/** @file Pin Rust's archived iterator contract and capture actual cold native-IO compiler invocations. */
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
import {dialsCratePair} from "./candidate-rust-immediate-install.mjs";
const hash=v=>sha256(canonicalJson(v));
export const rustDialsPins={
	"sources": "c182f8d0d66206bd871c0e36f8e7834c58badcb004f4d25c91828a8e6a24bb44"
	, "controlSources": "cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176"
	, "review": "b26cf57c3b128a499fc8fa091faa4f62a968110882f133f861ad06e1609ca40e"
	, "ordinary-source": {
		"tree": "be6b801961072ed9be7a62e884f04c2f684173de6fd529ca4f68397e8011ad9e"
		, "config": "02bc37be15531c6e1ad63cc07e53eb86dd565b2eab6d9abaa35960b8a7477eb9"
		, "snapshot": "0b9a58d0b10ef7d4e85c5dce88031f435110db47c2cb8f562e6143fbf175f234"
		, "receipt": "943511efb7486c5ac3a9409d458a390f31cea54826d65824fbf56b7c3c49c52f"
		, "elaboration": "118e53194035725481e96b09d9f6fa81d9e67fe6c28c7925f2ff6b0ad0727ad2"
		, "archives": {
			"component": {
				"bytes": 27476
				, "path": "archives/dials-1.0.0.crate"
				, "sha256": "7f471999bd2113668b561d91b71b3e4a691b507998aef7173024cd68780e4432"
			}
			, "runtime": {
				"bytes": 51323666
				, "path": "archives/lean-bridge-task-runtime-1.0.0-r7608b198a58c3d195363397ec40d2a466e3142bbd892694219ad3ab82b413114.crate"
				, "sha256": "0ec97ce75946eb464b7ec5a3cebe0cc2f54904839a50de85cb4c124212696573"
			}
		}
		, "opened": "60b1b5205d076c760393b903111724a70bec78e9335249d0ce69ca73b96d4e35"
	}
	, "reviewed-ir": {
		"tree": "0b9d8dceb6ee6aebc96a68ba38391bdcabeff2d108ed80caf5352b316af8f0f7"
		, "config": "d20e2a59b747836e68597f505ba63a78f12f008fc08c970ef17d10ae8300dbfd"
		, "snapshot": "6e97c41c772a50dbc2b2e8ea71c2735c74b1e588b6597c042d5c83a73d6eb468"
		, "receipt": "93400f4d284abccbb4c8154fb1e316dbfd7fe00b7da0b8ed32631e1bded79da9"
		, "elaboration": "7db57d9964585869b9e78c9be215cb9b9118bd499da9cf48f86fe49b08a9ee25"
		, "archives": {
			"component": {
				"bytes": 27484
				, "path": "archives/dials-1.0.0.crate"
				, "sha256": "89b533ff3632202b19829c943c07a0a923ac45885f614dd1a0b79e03863a7188"
			}
			, "runtime": {
				"bytes": 51323666
				, "path": "archives/lean-bridge-task-runtime-1.0.0-r7608b198a58c3d195363397ec40d2a466e3142bbd892694219ad3ab82b413114.crate"
				, "sha256": "0ec97ce75946eb464b7ec5a3cebe0cc2f54904839a50de85cb4c124212696573"
			}
		}
		, "opened": "448c3d484f8c32d56bfaf78962b40cc3b3c8e06a7122730e7e8e6d47ae8d4e18"
	}
};
/**
 * Prepare the original selections with an independently archived review and real Lake capture.
 *
 * @param cwd - Clean immutable source checkout.
 * @param revision - Original control or repaired compiler revision.
 */
export async function repairedRustDialsInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));const inputs=await dialsInputs(cwd,"cargo",revision);
	if(revision===product)
	{assertRepairedDialsSources(inputs.sources,rustDialsPins.controlSources);assert.equal(hash(inputs.sources),rustDialsPins.sources);}
	else assert.equal(hash(inputs.sources),rustDialsPins.controlSources);
	const raw=await readFile(new URL("../../tests/fixtures/candidate-rust-immediate/Dials.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),rustDialsPins.review);dialsSites(review,"cargo");
	const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");
	const prepare=async route=>{
		assert.ok(dialsRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-rust-dials-source-")),projectRoot=join(directory,"source"),pin=rustDialsPins[route];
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
export function rustDialsBuildOptions(prepared,route,outputRoot)
{
	assert.ok(dialsRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,rustDialsPins[route].snapshot);return {projectRoot: prepared.projectRoot,outputRoot,targets: ["cargo"],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Check the exact profile, complete compiler outputs and non-overlapping build roots.
 *
 * @param c - Actual invocation capture.
 * @param d - Actual canonical compiler files.
 * @param roots - Previously used author/output identities.
 */
export function checkRustDialsCapture(c,d,roots)
{
	const {route,pass}=c,pin=rustDialsPins[route];assert.ok(dialsRoutes.includes(route)&&["first","second"].includes(pass));const {configuration,manifest,receipt,ir,elaboration: ev}=d,pair=dialsCratePair(receipt.packages),p=pair.component,binding=hashBindingIr(ir),review=route==="reviewed-ir"?rustDialsPins.review:null;
	assert.deepEqual([hash(configuration),hash(receipt),hash(ir),hash(ev)],[pin.config,pin.receipt,rustDialsPins.review,pin.elaboration]);dialsSites(ir,"cargo");assert.equal(receipt.packages.length,2);
	assert.deepEqual(Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]])),pin.archives);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: p.profile,component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});
	assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: p.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);
	assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);
	assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],[true,[],[],[]]);
	assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["cargo"],tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(manifest),binding,receipt: pin.receipt,elaboration: pin.elaboration,archives: pin.archives});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Rust Dials compiler root");roots.add(id);}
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
export async function captureRustDialsBuild(options,built,data,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=rustDialsPins[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["cargo"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});
	for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));
	if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"dials.binding-ir.json"))),rustDialsPins.review);
	const capture={product,route,pass,author: sha256(author),output: sha256(output),cache: options.cache,targets: options.targets,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed-ir"?rustDialsPins.review:null,config: hash(data.configuration),manifest: hash(data.manifest),binding: hashBindingIr(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkRustDialsCapture(capture,data,roots);return capture;
}

/** @file Reconstruct original Gauge/Inspector authors and capture real repaired host-record compiler outputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {pairRoutes,rustPairSites} from "./candidate-rust-pair-archives.mjs";
const hash=v=>sha256(canonicalJson(v)),base="tests/fixtures/ruby-host-meter/",fixtureFiles=["Workshop.lean","consumer.rb","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json","lean-toolchain","nominals.rb","scalars.rb"];
export const rustPairSourceFiles=["LICENSE","tests/fixtures/dotnet-host-record/Workshop.lean","tests/fixtures/php-host-members/Workshop.lean","tests/fixtures/ruby-host-meter/Workshop.lean","tests/fixtures/ruby-host-meter/consumer.rb","tests/fixtures/ruby-host-meter/lakefile.toml","tests/fixtures/ruby-host-meter/lean-bridge.exports.json","tests/fixtures/ruby-host-meter/lean-bridge.hosts.json","tests/fixtures/ruby-host-meter/lean-toolchain","tests/fixtures/ruby-host-meter/nominals.rb","tests/fixtures/ruby-host-meter/scalars.rb","tests/fixtures/rust-host-record/Inspector.lean","tests/fixtures/rust-host-record/consumer.rs","tests/helpers/native-effect-consumers.mjs","tests/helpers/native-effect-packages.mjs","tests/helpers/native-host-import-check.mjs","tests/helpers/offline-author-cli.mjs","tests/helpers/rust-host-installed-app.mjs","tests/helpers/rust-host-record-installed.mjs","tests/helpers/rust-task-install.mjs"];
export const rustPairBuildPins={"ordinary": {"tree": "343e94b2d3d4ba782b100e6ca9108b6b96a52b714a134099b87ec8c8b73b45d7","config": "1855b8933b3a17a83cbe54cac0d1ca5bbe4e2b5955de087eea5ac664b1fe1c2e","snapshot": "9a4d3460814d7d8c24e88a72f5480a9d60853e4c099718f8c971e57e8aeeb1d1","receipt": "a4848cfc6ce32dda4cba94f92895e323d764c114e86366af1b0548f900b4731f","ir": "5994c2287752b17afe29b5c2e7ec4fa8233e644634e664925451f417b7f4bb84","elaboration": "b22b950d4e1dba12cfb26cd4b979201312493f95ce78793882e9c1477f112a76","binding": "dc9f20662df9793392233f5fd5437825da4202d30d0fcf32f8e80c64752195e9","component": "66b5808bc36a3a849a06a00eb2492d343a49d091cb91f2b608515c7b127ef590"}
	, "reviewed": {"tree": "440c0e3971ce986dcf9807c530459c6b01f905b4bfc33d7308694f8da7bb0ddc","config": "a2242d2129afce8d70d35ed40c304fc3ba94f4bac9e42c9caf9ea8affbb1bf6b","snapshot": "5a8919e6215f7e75d0dbd09a8bb7d5b80d5eebafccb539bbd14d139524efae30","receipt": "bbcdfddd800f9eb22a01de56b64e963a598601a5eb3858846c89fd810a52258e","ir": "8182c615952eede9ddd397264687f7c7e18f6346507d4addfd11ea12ff36996a","elaboration": "93715cbb39cfa8e352c81bcd9dc0108a9c1de33aac8ba474cfe2ac99da313129","binding": "b87e994febad24df2da9ecb9faee6ec86542288efa2bce869c5bba7b79a588db","component": "594c65e88feed35706f928686c4aed5050def8bbf1707d8d93b094fafc986245"}
	, "peer": {"tree": "37de857d8d620a1989aa8354ffb82fbd3089910a64229c1d7226c6825bebdacf","config": "6af61949b43dbd694194db2c9ef4a112fcc8e0118aca8c9cfae0c06e7d217e8c","snapshot": "e8cbf5776ff2d111615abaf5e12b12d97b4e367c19af32c131513deeccf4ca80","receipt": "c99f2c0bec3baf12585afced1d4888ea869e17223847d9efd10f1247b2ecc5b4","ir": "b757da8ef8841de20f599120bfc46d2d3dc98f0aa5317e5b9bae23efb622e638","elaboration": "daf98c8f8cf3393c8c0def0a09d457ecf0f24eaa26871406b6e9717a5c6a9159","binding": "210aa65de6667fefc76a18db5c05571efa9587b0226c3eac2bf8aa991ba5f8cf","component": "34af3128da17689fb46570d4691b59561e3f194f01d63a10f44a2efecca2abe3"}};
export const repairedRustPairSources="15a6c85ee0b063b1b10d17f8303b5a19adee7aedfc9ba24b3d4bb21d866a6ee1";
export const rustPairReview="8182c615952eede9ddd397264687f7c7e18f6346507d4addfd11ea12ff36996a";
export const rustPairRefusalPins={review: "7cabe66ab22225d8e075ee5cd9ddfc15a051d68ee0a3382550b37ed0943680f7",tree: "c793e80db37de6466c403b8ce3d4a7322258981d82a4209d97909c2e234fd8ab",snapshot: "f88dc68431919f6d02e48bf2400fbb0c59beec544a7cea102b5d2e505d7fe9c6"};
/**
 * Load unchanged original sources and the separately archived reviewed API.
 *
 * @param cwd - Immutable producer checkout.
 * @param revision - Original control or repaired compiler.
 */
export async function repairedRustPairInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));assert.equal(await realpath(process.cwd()),await realpath(cwd));const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const bytes={},sources={};
	for(const p of rustPairSourceFiles)
	{const raw=await readFile(join(cwd,p));assert.deepEqual(raw,git("show",revision+":"+p));bytes[p]=raw;sources[p]=sha256(raw);}
	if(revision===product)
	{assertRepairedDialsSources(sources,"dd6f481d59e90a6fda598b0387e7f725d20768c009de467b98b03783cb6321d6");assert.equal(hash(sources),repairedRustPairSources);}else assert.equal(hash(sources),"dd6f481d59e90a6fda598b0387e7f725d20768c009de467b98b03783cb6321d6");
	const reviewBytes=await readFile(new URL("../../tests/fixtures/candidate-rust-pair/Gauge.binding-ir.json",import.meta.url)),review=JSON.parse(reviewBytes);assert.equal(reviewBytes.toString(),canonicalJson(review));assert.equal(sha256(reviewBytes),rustPairReview);rustPairSites(review);const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs");
	const prepare=async route=>{
		assert.ok(pairRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-rust-pair-author-")),projectRoot=join(directory,"source"),pin=rustPairBuildPins[route];try
		{
			await mkdir(projectRoot);for(const n of fixtureFiles)await writeFile(join(projectRoot,n),bytes[base+n],{flag: "wx"});await writeFile(join(projectRoot,"LICENSE"),bytes.LICENSE,{flag: "wx"});
			const hosts=JSON.parse(bytes[base+"lean-bridge.hosts.json"]);hosts.types[0].host.targets=["rust"];hosts.types[0].documentation.summary="An application-owned Rust object with a read method.";await writeFile(join(projectRoot,"lean-bridge.hosts.json"),canonicalJson(hosts));
			const configuration=JSON.parse(bytes[base+"lean-bridge.exports.json"]);configuration.targets={cargo: {name: route==="peer"?"inspector":"workshop",version: "1.0.0"}};
			if(route==="peer")
			{await rm(join(projectRoot,"Workshop.lean"));await writeFile(join(projectRoot,"Inspector.lean"),bytes["tests/fixtures/rust-host-record/Inspector.lean"],{flag: "wx"});await writeFile(join(projectRoot,"lakefile.toml"),'name="inspector"\nversion="1.0.0"\n[[lean_lib]]\nname="Inspector"\n');configuration.modules=["Inspector"];configuration.exports=["Inspector.increment"];}
			else
			{
				await writeFile(join(projectRoot,"Workshop.lean"),bytes["tests/fixtures/dotnet-host-record/Workshop.lean"].toString().replaceAll("LeanBridge.Host.Dotnet","LeanBridge.Host.Rust"));if(route==="ordinary")configuration.exports=["Gauge.createPair","Gauge.flip","Gauge.sumRead","Gauge.choose","Gauge.duplicateSample"];else
				{delete configuration.exports;await writeFile(join(projectRoot,"records.binding-ir.json"),reviewBytes,{flag: "wx"});}
			}
			await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(configuration));assert.equal(hash(configuration),pin.config);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {directory,projectRoot,configuration,lakeSnapshot};
		}catch(e)
		{await rm(directory,{recursive: true});throw e;}
	};
	const prepareReordered=async()=>{
		const p=await prepare("reviewed");try
		{
			const bad=structuredClone(review);bad.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();const source=canonicalJson(bad);assert.equal(sha256(source),rustPairRefusalPins.review);await writeFile(join(p.projectRoot,"records.binding-ir.json"),source);const tree=(await inspectLeanProject(p.projectRoot)).sourceTreeSha256;assert.equal(tree,rustPairRefusalPins.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot: p.projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,rustPairRefusalPins.snapshot);return {...p,lakeSnapshot,tree,review: sha256(source)};
		}catch(e)
		{await rm(p.directory,{recursive: true});throw e;}
	};return {sources,review,client: bytes["tests/fixtures/rust-host-record/consumer.rs"],prepare,prepareReordered,load};
}
/**
 * Forward the actual Lake capture, with all compiler caches disabled.
 *
 * @param prepared - Actual source and dependency snapshot.
 * @param route - Gauge author path or independent Inspector.
 * @param outputRoot - Fresh native compiler output directory.
 */
export function rustPairBuildOptions(prepared,route,outputRoot)
{
	assert.ok(pairRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,rustPairBuildPins[route].snapshot);return {projectRoot: prepared.projectRoot,outputRoot,targets: ["cargo"],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Authenticate all compiler files, exact original archives and disjoint source/output roots.
 *
 * @param c - Actual invocation capture.
 * @param d - Files read from this invocation.
 * @param roots - Previously observed author/output identities.
 */
export function checkRustPairCapture(c,d,roots)
{
	const {route,pass}=c;assert.ok(pairRoutes.includes(route)&&["first","second"].includes(pass));const pin=rustPairBuildPins[route],{configuration,manifest,receipt,ir,elaboration: ev}=d,p=receipt.packages.find(p=>p.role==="component"),provider=receipt.packages.find(p=>p.role==="runtime"),binding=hostPublicHash(ir),review=route==="reviewed"?rustPairReview:null;
	assert.deepEqual([hash(configuration),hash(receipt),hash(ir),hash(ev),binding,p.artifacts[0].sha256,provider.artifacts[0].sha256],[pin.config,pin.receipt,pin.ir,pin.elaboration,pin.binding,pin.component,"0ec97ce75946eb464b7ec5a3cebe0cc2f54904839a50de85cb4c124212696573"]);assert.equal(receipt.packages.length,2);assert.equal(p.profile,"native-rust-host-v1");if(route!=="peer")rustPairSites(ir);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: p.profile,component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});
	assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: p.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);assert.deepEqual([ev.selection.hostModule,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],["LeanBridge.Host.Rust",[],[],[]]);
	const archives=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]));assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["cargo"],tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(manifest),binding,receipt: pin.receipt,elaboration: pin.elaboration,archives});for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Rust Pair compiler root");roots.add(id);}
}
/**
 * Check the actual reordered-review rejection and its newly captured source/snapshot.
 *
 * @param r - Actual failed compiler invocation, error and absent-output observation.
 * @param roots - Previously observed compiler source/output identities.
 */
export function checkRustPairRefusal(r,roots)
{
	assert.deepEqual(r,{product,route: "reviewed",author: r.author,output: r.output,targets: ["cargo"],cache: {policy: "off",directory: null},...rustPairRefusalPins,error: r.error,noRelease: true});assert.deepEqual(Object.keys(r.error).sort(),["code","message","name"]);assert.ok(r.error.code===null||typeof r.error.code==="string");assert.equal(typeof r.error.name,"string");assert.match(r.error.message,/Reviewed API differs/u);for(const id of [r.author,r.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused reordered-review compiler root");roots.add(id);}
}
/**
 * Read the actual compiler return and files before removing its private author/output directories.
 *
 * @param options - Real immutable compiler invocation.
 * @param built - Its actual return value.
 * @param data - Actual source configuration and compiler files.
 * @param route - Gauge author path or Inspector.
 * @param pass - First or second independent cold build.
 * @param roots - Previously observed source/output identities.
 */
export async function captureRustPairBuild(options,built,data,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=rustPairBuildPins[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["cargo"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"records.binding-ir.json"))),rustPairReview);
	const c={product,route,pass,author: sha256(author),output: sha256(output),cache: options.cache,targets: options.targets,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed"?rustPairReview:null,config: hash(data.configuration),manifest: hash(data.manifest),binding: hostPublicHash(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkRustPairCapture(c,data,roots);return c;
}

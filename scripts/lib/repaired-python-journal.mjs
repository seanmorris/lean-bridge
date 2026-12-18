/** @file Reconstruct original Journal authors and capture actual ABI-specific Python IO compiler outputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {pythonJournalAbis,pythonJournalRoutes} from "./python-journal-original.mjs";
import {checkJournalSites} from "./rust-journal-contract.mjs";
const hash=v=>sha256(canonicalJson(v)),base="tests/fixtures/native-sync-io/";
export const pythonJournalSourceFiles=["tests/fixtures/native-sync-io/Journal.lean","tests/fixtures/native-sync-io/lakefile.toml","tests/fixtures/native-sync-io/lean-toolchain","tests/fixtures/native-sync-io/lean-bridge.exports.json","tests/fixtures/native-sync-io-clients/consumer.py","tests/helpers/native-sync-handoffs.mjs","tests/helpers/native-effect-packages.mjs","tests/helpers/native-effect-consumers.mjs","tests/helpers/package-set.mjs","src/build/canonical-build.mjs","src/release/package-set-receipt.mjs","src/release/host-pypi.mjs","src/backends/python/host-exports.mjs","src/backends/python/host-runtime.py","package-lock.json"];
export const pythonJournalVersions={"311": "3.11.18","312": "3.12.16"};
export const pythonJournalAuthorPins={
	config: "80768ae1ed06e0d010635701b25da2d6b1a1abac3f4595386b2941c57845c7cf"
	, configurationSource: "ad203c239d3892c922442ca57c5f55a2ba61f1d5feb51b3cd1ae3b81ff66f588"
	, review: "4be8cfea5c76a24aa09bd15a13ff3ae0477729ae6d009c46ab12ec90926503f5"
	, controlSources: "4df99037cace7ef13ceed7bf7a8488f39d2b8d5c14cc3e9eb5f77302827c7fdd"
	, sources: "6dbc36693102b4e602b9cb910cf02624cdb7e79430fe30dcd5bc35d76e8a67ec"
	, ordinary: {tree: "5622e17de5d82ffc1f473141f213b202ae99839cc04b5d511abfe141be990c62",snapshot: "d4f3b27828e5c55faad0a7fbc08864fb9393b863d3f9a9f79a881340a44fd113",elaboration: "9583961931cf90cfbd654618d00c4434f1e662df469462b028b436e6164cb453"}
	, reviewed: {tree: "4b4814aa352c9e9247241512e918d41d6aa86d402d04218523217cce442021c0",snapshot: "78fd50b45935197fab78dbb827d7cc5157f93c4a953475b669cb5ded7139112b",elaboration: "8be29e4f957a4434d60638b4a0fb28d3404d765dea67826d1ec7269e4c3475ae"}
};
/**
 * Preserve original source bytes and use the review independently recovered from Python's own wheels.
 *
 * @param cwd - Immutable producer checkout.
 * @param revision - Original control or repaired compiler.
 */
export async function repairedPythonJournalInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));assert.equal(await realpath(process.cwd()),await realpath(cwd));const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const sources={},files={};for(const p of pythonJournalSourceFiles)
	{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show",revision+":"+p));sources[p]=sha256(b);if(p.startsWith(base))files[p.slice(base.length)]=b;}
	if(revision===product)
	{assertRepairedDialsSources(sources,pythonJournalAuthorPins.controlSources);assert.equal(hash(sources),pythonJournalAuthorPins.sources);}else assert.equal(hash(sources),pythonJournalAuthorPins.controlSources);
	const raw=await readFile(new URL("../../tests/fixtures/candidate-python-journal/Journal.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),pythonJournalAuthorPins.review);checkJournalSites(review);const clients={original: await readFile(join(cwd,"tests/fixtures/native-sync-io-clients/consumer.py"))};for(const n of ["boundary.py","observe.py"])
	{clients[n]=await readFile(new URL("../../tests/fixtures/candidate-python-journal/"+n,import.meta.url));sources["verifier:"+n]=sha256(clients[n]);}
	const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs"),configuration=JSON.parse(files["lean-bridge.exports.json"]);assert.equal(hash(configuration),pythonJournalAuthorPins.config);assert.equal(sha256(files["lean-bridge.exports.json"]),pythonJournalAuthorPins.configurationSource);const prepare=async route=>{
		assert.ok(pythonJournalRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-python-journal-author-")),projectRoot=join(directory,"source"),pin=pythonJournalAuthorPins[route];try
		{
			await mkdir(projectRoot);for(const [n,b] of Object.entries(files))await writeFile(join(projectRoot,n),b,{flag: "wx"});if(route==="reviewed")await writeFile(join(projectRoot,"journal.binding-ir.json"),raw,{flag: "wx"});assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {directory,projectRoot,configuration,configurationSource: pythonJournalAuthorPins.configurationSource,lakeSnapshot};
		}catch(e)
		{await rm(directory,{recursive: true});throw e;}
	};return {sources,review,clients,prepare,load};
}
/**
 * Forward the actual snapshot and selected Python interpreter without emitting the producer's environment.
 *
 * @param prepared - Actual source and dependency snapshot.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or independent reviewed author.
 * @param outputRoot - Fresh compiler output directory.
 * @param python - Real interpreter path.
 */
export function pythonJournalBuildOptions(prepared,abi,route,outputRoot,python)
{
	assert.ok(pythonJournalAbis.includes(abi)&&pythonJournalRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,pythonJournalAuthorPins[route].snapshot);assert.equal(typeof python,"string");assert.ok(python.startsWith("/"));return {projectRoot: prepared.projectRoot,outputRoot,targets: ["pypi"],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_PYTHON: python}};
}
/**
 * Validate compiler provenance and integrity without substituting old binary snapshots for new installed behavior.
 *
 * @param c - Actual invocation and selected interpreter identity.
 * @param d - Actual source configuration and compiler outputs.
 * @param roots - Previously observed source/output roots.
 */
export function checkPythonJournalCapture(c,d,roots)
{
	const {abi,route,pass}=c;assert.ok(pythonJournalAbis.includes(abi)&&pythonJournalRoutes.includes(route)&&["first","second"].includes(pass));const pin=pythonJournalAuthorPins[route],{configuration,configurationSource,manifest,receipt,ir,elaboration: ev}=d,component=receipt.packages.find(p=>p.role==="component"),runtime=receipt.packages.find(p=>p.role==="runtime"),binding=hashBindingIr(ir),review=route==="reviewed"?pythonJournalAuthorPins.review:null;checkJournalSites(ir);assert.equal(receipt.packages.length,2);assert.deepEqual([hash(configuration),configurationSource,hash(ir),hash(ev)],[pythonJournalAuthorPins.config,pythonJournalAuthorPins.configurationSource,pythonJournalAuthorPins.review,pin.elaboration]);assert.deepEqual([component.name,component.version,component.profile,component.requires,runtime.name,runtime.requires],["lean-journal","1.0.0","native-python-io-v1",[{ecosystem: "pypi",name: "lean-bridge-host-runtime",version: runtime.version}],"lean-bridge-host-runtime",[]]);assert.equal(component.artifacts[0].path,"archives/lean_journal-1.0.0-cp"+abi+"-cp"+abi+"-linux_x86_64.whl");assert.equal(component.runtimeIdentity,runtime.runtimeIdentity);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: component.profile,component: ir.component,packages: receipt.packages,configurationSha256: pythonJournalAuthorPins.config,nativeRuntimeIdentity: component.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: component.profile,bindingIrSha256: binding,runtimeIdentity: component.runtimeIdentity}]]);assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pythonJournalAuthorPins.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],[true,[],[],[]]);assert.equal(c.python.version,"Python "+pythonJournalVersions[abi]);assert.deepEqual(Object.keys(c.python).sort(),["command","sha256","version"]);for(const h of [c.python.sha256,c.python.command])assert.match(h,/^[a-f0-9]{64}$/u);const archives=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]));for(const a of Object.values(archives))
	{assert.match(a.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);}
	assert.deepEqual(c,{product,abi,route,pass,author: c.author,output: c.output,targets: ["pypi"],cache: {policy: "off",directory: null},python: c.python,tree: pin.tree,snapshot: pin.snapshot,review,config: pythonJournalAuthorPins.config,configurationSource,manifest: hash(manifest),binding,receipt: hash(receipt),elaboration: pin.elaboration,archives});for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Python Journal compiler root");roots.add(id);}
}
/**
 * Read the real compiler return, source/output files and selected interpreter before removing private build roots.
 *
 * @param options - Actual immutable compiler invocation.
 * @param built - Its actual return value.
 * @param data - Files read from this invocation.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or independently reviewed author.
 * @param pass - First or second cold build.
 * @param roots - Previously observed compiler roots.
 */
export async function capturePythonJournalBuild(options,built,data,abi,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),python=await realpath(options.environment.LEAN_BRIDGE_PYTHON);assert.equal(options.lakeSnapshot?.sha256,pythonJournalAuthorPins[route].snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["pypi"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});assert.equal(sha256(await readFile(join(author,"lean-bridge.exports.json"))),data.configurationSource);for(const [name,value] of [["native-release.json",data.manifest],["package-set-receipt.json",data.receipt],["binding-ir.json",data.ir],["host-export-evidence.json",data.elaboration]])assert.deepEqual(await readFile(join(output,name)),Buffer.from(canonicalJson(value)));if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"journal.binding-ir.json"))),pythonJournalAuthorPins.review);
	const pin=pythonJournalAuthorPins[route],capture={product,abi,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,python: {command: sha256(python),sha256: sha256(await readFile(python)),version: execFileSync(python,["--version"],{encoding: "utf8"}).trim()},tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed"?pythonJournalAuthorPins.review:null,config: hash(data.configuration),configurationSource: data.configurationSource,manifest: hash(data.manifest),binding: hashBindingIr(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPythonJournalCapture(capture,data,roots);return capture;
}

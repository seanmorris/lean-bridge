/** @file Recreate Counting's original independent authors and capture actual two-ABI native compiler outputs. */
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
import {pythonCountingAbis,pythonCountingRoutes} from "./python-counting-original.mjs";
import {pythonFloors} from "./candidate-python-immediate-replay.mjs";
import {checkImmediatePythonSites} from "./candidate-python-immediate.mjs";
const hash=v=>sha256(canonicalJson(v));
export const pythonCountingVersions=pythonFloors;
export const pythonCountingSourceFiles=["LICENSE","tests/helpers/python-sync-iterator.mjs","tests/fixtures/python-sync-iterator/Counting.lean","tests/fixtures/python-sync-iterator/client.py","tests/fixtures/python-sync-iterator/fork.py","src/build/canonical-build.mjs","src/build/lake-dependency-snapshot.mjs","src/release/host-pypi.mjs","tests/helpers/package-set.mjs","src/release/package-set-receipt.mjs","src/backends/python/host-exports.mjs","src/backends/python/host-runtime.py","src/analyze/HostExports.lean","src/analyze/host-export-model.mjs","src/analyze/native-host-effects.mjs","package-lock.json"];
export const pythonCountingPins={
	sources: "c590c5ab74f4abe5c7cc3a8b04108dec1322ad963013df9ffcd513d8d11e71fd"
	, review: "a1504e0814755f9f4bb672eccc5abe9ec1e456b6fc0f8341717917a263ae142d"
	, ordinary: {tree: "efc6137afd783f187887f4654984999966f9086634aa4e1d26fe617fa38d28ab",config: "c4784e94c05e056ff68dcbd113732324a8d7738f42aceda6dc67a69e469f6a04",snapshot: "000328ce298dc37b3b1995d035acdddf5a939540f5a9ab4c533f6226e2490cc2",elaboration: "90e26625c215122dc2b36c146a0e86187bf5e6c42bcda4ac247c6cc98fe39b2a"}
	, reviewed: {tree: "e981109761db8c22258fe7b2a90ab793c06442e75684f5a6fe2a4e6feb4e53dd",config: "6bcf30bd372ecff68e7ead386ff86acab57bb9ac7658c0ede24a4b8f0cda78e8",snapshot: "0d397ff54dae94129ab8f7440d8fb2a3036cdf047ee853b1f49e294dff05b19f",elaboration: "1d5dd8a4a3561b3e5482f4a53cc4980ce5bed8a94a100c94446269b434ff6e3c"}
};
/**
 * Pin the immutable compiler and original source bytes; independently prepare each reviewed or ordinary source tree.
 *
 * @param cwd - Immutable product checkout.
 * @param revision - Original or repaired compiler revision.
 */
export async function repairedPythonCountingInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));assert.equal(await realpath(process.cwd()),await realpath(cwd));const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const sources={},files={};for(const p of pythonCountingSourceFiles)
	{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show",revision+":"+p));sources[p]=sha256(b);files[p]=b;}assert.equal(hash(sources),pythonCountingPins.sources);const raw=await readFile(new URL("../../tests/fixtures/candidate-python-counting/Counting.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),pythonCountingPins.review);const clients={"client.py": files["tests/fixtures/python-sync-iterator/client.py"],"fork.py": files["tests/fixtures/python-sync-iterator/fork.py"]};for(const n of ["boundary.py","observe.py"])
	{clients[n]=await readFile(new URL("../../tests/fixtures/candidate-python-counting/"+n,import.meta.url));sources["verifier:"+n]=sha256(clients[n]);}
	const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs"),prepare=async route=>{
		assert.ok(pythonCountingRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-python-counting-")),projectRoot=join(directory,"source"),pin=pythonCountingPins[route],iterators=[["numbers","next","finish"],["checked","checkedNext","finish"],["units","nextUnit","writes"]].map(([open,next,close])=>({open: "Counting."+open,next: "Counting."+next,close: "Counting."+close})),configuration={schemaVersion: 1,modules: ["Counting"],nativeEffects: ["filesystem"],iterators,targets: {pypi: {name: "lean-counting",version: "1.0.0"}},...route==="ordinary"?{exports: ["Counting.counts",...iterators.map(i=>i.open)]}:{}};try
		{
			await mkdir(projectRoot);for(const [n,b] of Object.entries({"Counting.lean": files["tests/fixtures/python-sync-iterator/Counting.lean"],LICENSE: files.LICENSE,"lean-toolchain": "leanprover/lean4:v4.32.2\n","lakefile.toml": 'name = "counting"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Counting"\n',"lean-bridge.exports.json": canonicalJson(configuration)}))await writeFile(join(projectRoot,n),b,{flag: "wx"});if(route==="reviewed")await writeFile(join(projectRoot,"counting.binding-ir.json"),raw,{flag: "wx"});assert.equal(hash(configuration),pin.config);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {directory,projectRoot,configuration,lakeSnapshot};
		}catch(e)
		{await rm(directory,{recursive: true});throw e;}
	};return {sources,review,clients,prepare,load};
}
/**
 * Forward the real source snapshot and ABI interpreter with all compiler caches disabled.
 *
 * @param p - Real source and dependency snapshot.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or independent reviewed author.
 * @param outputRoot - Fresh output directory.
 * @param python - Actual ABI-selected interpreter.
 */
export function pythonCountingBuildOptions(p,abi,route,outputRoot,python)
{
	assert.ok(pythonCountingAbis.includes(abi)&&pythonCountingRoutes.includes(route));assert.equal(p.lakeSnapshot?.sha256,pythonCountingPins[route].snapshot);assert.ok(typeof python==="string"&&python.startsWith("/"));return {projectRoot: p.projectRoot,outputRoot,targets: ["pypi"],lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_PYTHON: python}};
}
/**
 * Check complete real compiler files, ABI selection and distinct source/output roots.
 *
 * @param c - Actual compiler invocation capture.
 * @param d - Actual source configuration and compiler output files.
 * @param roots - Previously used private build roots.
 */
export function checkPythonCountingCapture(c,d,roots)
{
	const {abi,route,pass}=c;assert.ok(pythonCountingAbis.includes(abi)&&pythonCountingRoutes.includes(route)&&["first","second"].includes(pass));const pin=pythonCountingPins[route],{configuration,manifest,receipt,ir,elaboration: ev}=d,p=receipt.packages.find(p=>p.role==="component"),rt=receipt.packages.find(p=>p.role==="runtime"),binding=hashBindingIr(ir),review=route==="reviewed"?pythonCountingPins.review:null;assert.deepEqual([hash(configuration),hash(ir),hash(ev)],[pin.config,pythonCountingPins.review,pin.elaboration]);checkImmediatePythonSites(ir,ev);assert.equal(receipt.packages.length,2);assert.deepEqual([p.name,p.version,p.profile,p.requires,rt.name,rt.requires],["lean-counting","1.0.0","native-python-io-v1",[{ecosystem: "pypi",name: "lean-bridge-host-runtime",version: rt.version}],"lean-bridge-host-runtime",[]]);assert.equal(p.artifacts[0].path,"archives/lean_counting-1.0.0-cp"+abi+"-cp"+abi+"-linux_x86_64.whl");assert.equal(p.runtimeIdentity,rt.runtimeIdentity);assert.deepEqual(manifest,{schemaVersion: 1,profile: p.profile,component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: p.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);assert.deepEqual(Object.keys(c.python).sort(),["command","sha256","version"]);assert.equal(c.python.version,"Python "+pythonFloors[abi]);for(const h of [c.python.command,c.python.sha256])assert.match(h,/^[a-f0-9]{64}$/u);const archives=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]));for(const a of Object.values(archives))
	{assert.match(a.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);}assert.deepEqual(c,{product,abi,route,pass,author: c.author,output: c.output,targets: ["pypi"],cache: {policy: "off",directory: null},python: c.python,tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(manifest),binding,receipt: hash(receipt),elaboration: pin.elaboration,archives});for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Counting compiler root");roots.add(id);}
}
/**
 * Capture the actual invocation, interpreter binary, compiler return and files before removing its source.
 *
 * @param options - Actual immutable compiler invocation.
 * @param built - Actual compiler return.
 * @param data - Files read from this invocation.
 * @param abi - Required interpreter ABI.
 * @param route - Ordinary or independent reviewed author.
 * @param pass - First or second cold build.
 * @param roots - Previously used compiler roots.
 */
export async function capturePythonCountingBuild(options,built,data,abi,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),python=await realpath(options.environment.LEAN_BRIDGE_PYTHON);assert.equal(options.lakeSnapshot?.sha256,pythonCountingPins[route].snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["pypi"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"counting.binding-ir.json"))),pythonCountingPins.review);const c={product,abi,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,python: {command: sha256(python),sha256: sha256(await readFile(python)),version: execFileSync(python,["--version"],{encoding: "utf8"}).trim()},tree: pythonCountingPins[route].tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed"?pythonCountingPins.review:null,config: hash(data.configuration),manifest: hash(data.manifest),binding: hashBindingIr(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPythonCountingCapture(c,data,roots);return c;
}

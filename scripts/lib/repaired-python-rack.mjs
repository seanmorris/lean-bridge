/** @file Reconstruct Python's original Rack authors and capture actual ABI-specific repaired compiler outputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {pythonRackAbis,pythonRackRoutes} from "./python-rack-original.mjs";
import {pythonFloors} from "./candidate-python-immediate-replay.mjs";
import {checkPythonHostFieldSites} from "./candidate-python-host-fields.mjs";
const hash=v=>sha256(canonicalJson(v)),base="tests/fixtures/python-host-meter/",projectFiles=["lean-bridge.hosts.json","LICENSE","Workshop/Internal.lean","lean-toolchain","lakefile.toml","lean-bridge.exports.json","Workshop.lean"];
export const pythonRackVersions=pythonFloors;
export const pythonRackSourceFiles=["scripts/lean-bridge.mjs","tests/fixtures/python-host-meter/LICENSE","tests/fixtures/python-host-meter/Workshop.lean","tests/fixtures/python-host-meter/Workshop/Internal.lean","tests/fixtures/python-host-meter/lakefile.toml","tests/fixtures/python-host-meter/lean-bridge.exports.json","tests/fixtures/python-host-meter/lean-bridge.hosts.json","tests/fixtures/python-host-meter/lean-toolchain","tests/fixtures/python-host-record/Workshop.lean","tests/fixtures/python-host-record/consumer.py","tests/helpers/lake-workspace.mjs","tests/helpers/native-effect-consumers.mjs","tests/helpers/package-set.mjs","tests/helpers/python-host-record-installed.mjs","package-lock.json","src/build/canonical-build.mjs","src/build/lake-dependency-snapshot.mjs","src/build/host-elaboration.mjs","src/release/host-pypi.mjs","src/release/package-set-receipt.mjs","src/backends/python/host-exports.mjs","src/backends/python/host-provider.mjs","src/backends/python/host-records.mjs","src/backends/python/owned-host-records.mjs","src/backends/python/host-runtime.py","src/backends/python/host-scalars.h","src/backends/lean/host-object.mjs","src/analyze/host-export-model.mjs","src/analyze/host-records.mjs","src/analyze/HostExports.lean"];
export const pythonRackPins={
	controlSources: "22e602ac234833c8834977389048a4e9ebff12558723e2dd8ee23b0b6c3b4187"
	, sources: "d6dd94dca586872efc597558d9a5d871cf35414146f3f166638ea177a92d0248"
	, importsSource: "1d550a5f46b28dc8dd00938c4c584feb89db58a9875aa41291e7034550bc6519"
	, imports: "c080e132304d8fff5d8dc8fbdc923dfde089f42596c2f80440576e6a33846779"
	, ordinary: {tree: "0a501b2c02508614799fb728152bad02cb2922147982b370fca2be4b0b259de2",config: "61dbbbe3b8fe2ab2594a1b7b965f3e30b617432c65006ce787160d4edd250a63",snapshot: "741634e22774f81743e1900cfc6b0a6e9e1a6648702be623ab45c564129a5e05",ir: "0bf697f01a63996b9d4afe13c768fde1a79f6f710f88cad2f5c20da7e05ee7ac",elaboration: "f6c525b479ddb9b8f4ce5a1e27abf5a88603ac14382142ad6c7a2923758320eb"}
	, reviewed: {tree: "de2b74ed6c46b94d9211d5d05e0b98d72d217093933f92f856ec4ea2b4c69290",config: "b5596be82f84de36c61602786565ce183434013af9aac2fb60b4f9b34af2b5d6",snapshot: "f13ae38bd07748f828e9e1366c5d02ca5e67e22f693fafb43110f862c0c1568d",ir: "d8344e314c4a6b1d274a12c92bc6d244a2881c50cd45ecfe1eacff0dd6107d3c",elaboration: "0fa250adc2804d5dffc486e535136ff2351e60efc338baf6dbee04945dfab3f9"}
};
export const pythonRackRefusalPins={review: "e07878b2ef58f294971968837102206b6ad05a86736735d9cdce8d7c8056bd14",tree: "67fa32d5d625ce3ed020afbc22278270e0daa645bd3697f1453a63a4c81eec82",snapshot: "3e414f44bb0c13c24d8c1003617d9eab95a5d93a7e3f5e78f64bb09acb70fa03"};
/**
 * Preserve the independent Python-owned review, imported Box contract and exact original authored source trees.
 *
 * @param cwd - Immutable producer checkout.
 * @param revision - Original or repaired compiler revision.
 */
export async function repairedPythonRackInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));assert.equal(await realpath(process.cwd()),await realpath(cwd));const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const sources={},files={};for(const p of pythonRackSourceFiles)
	{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show",revision+":"+p));sources[p]=sha256(b);files[p]=b;}if(revision===product)
	{assertRepairedDialsSources(sources,pythonRackPins.controlSources);assert.equal(hash(sources),pythonRackPins.sources);}else assert.equal(hash(sources),pythonRackPins.controlSources);
	const raw=await readFile(new URL("../../tests/fixtures/candidate-python-rack/Rack.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),pythonRackPins.reviewed.ir);checkPythonHostFieldSites(review);const clients={consumer: files["tests/fixtures/python-host-record/consumer.py"]};for(const n of ["boundary","observe"])
	{clients[n]=await readFile(new URL("../../tests/fixtures/candidate-python-rack/"+n+".py",import.meta.url));sources["verifier:"+n+".py"]=sha256(clients[n]);}const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs");
	/**
	 * Prepare one exact original author and its actual dependency snapshot.
	 *
	 * @param route - Ordinary or independently reviewed author.
	 */
	async function prepare(route)
	{
		assert.ok(pythonRackRoutes.includes(route));const directory=await mkdtemp(join(tmpdir(),"lb-python-rack-")),projectRoot=join(directory,"source"),pin=pythonRackPins[route],configuration=JSON.parse(files[base+"lean-bridge.exports.json"]),imports=JSON.parse(files[base+"lean-bridge.hosts.json"]);try
		{
			await mkdir(projectRoot);for(const n of projectFiles)
			{const file=join(projectRoot,n);await mkdir(dirname(file),{recursive: true});await writeFile(file,files[n==="Workshop.lean"?"tests/fixtures/python-host-record/Workshop.lean":base+n],{flag: "wx"});}if(route==="ordinary")configuration.exports=["Workshop.shared","Workshop.reorder","Workshop.selectPrimary","Workshop.weigh"];else
			{delete configuration.exports;await writeFile(join(projectRoot,"public.binding-ir.json"),raw,{flag: "wx"});}await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(configuration));assert.equal(hash(configuration),pin.config);assert.equal(hash(imports),pythonRackPins.imports);assert.equal(sha256(files[base+"lean-bridge.hosts.json"]),pythonRackPins.importsSource);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {directory,projectRoot,configuration,imports,importsSource: pythonRackPins.importsSource,lakeSnapshot};
		}catch(e)
		{await rm(directory,{recursive: true});throw e;}
	}
	/** Prepare the changed field review with a newly captured source and Lake snapshot. */
	async function prepareReordered()
	{
		const p=await prepare("reviewed");try
		{
			const bad=structuredClone(review);bad.types.find(t=>t.id==="lean:Workshop.Rack").fields.reverse();const source=canonicalJson(bad);await writeFile(join(p.projectRoot,"public.binding-ir.json"),source);const tree=(await inspectLeanProject(p.projectRoot)).sourceTreeSha256,lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot: p.projectRoot,includeProject: true,allowMissingLock: true});assert.deepEqual({review: sha256(source),tree,snapshot: lakeSnapshot.sha256},pythonRackRefusalPins);assert.notEqual(tree,pythonRackPins.reviewed.tree);assert.notEqual(lakeSnapshot.sha256,p.lakeSnapshot.sha256);return {...p,tree,review: sha256(source),lakeSnapshot};
		}catch(e)
		{await rm(p.directory,{recursive: true});throw e;}
	}return {sources,review,clients,prepare,prepareReordered,load};
}
/**
 * Forward the actual source/Lake snapshot and selected ABI executable with no compiler cache.
 *
 * @param p - Real prepared author and dependency snapshot.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or independently reviewed author.
 * @param outputRoot - Fresh output directory.
 * @param python - Actual ABI-selected interpreter path.
 */
export function pythonRackBuildOptions(p,abi,route,outputRoot,python)
{
	assert.ok(pythonRackAbis.includes(abi)&&pythonRackRoutes.includes(route));assert.equal(p.lakeSnapshot?.sha256,pythonRackPins[route].snapshot);assert.ok(typeof python==="string"&&python.startsWith("/"));return {projectRoot: p.projectRoot,outputRoot,targets: ["pypi"],lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_PYTHON: python}};
}
/**
 * Validate actual manifest, imported ownership contract, independent public model and distinct compiler roots.
 *
 * @param c - Actual compiler invocation capture.
 * @param d - Actual source configuration and native compiler output files.
 * @param roots - Previously observed private source/output identities.
 */
export function checkPythonRackCapture(c,d,roots)
{
	const {abi,route,pass}=c;assert.ok(pythonRackAbis.includes(abi)&&pythonRackRoutes.includes(route)&&["first","second"].includes(pass));const pin=pythonRackPins[route],{configuration,imports,importsSource,manifest,receipt,ir,elaboration: ev}=d,p=receipt.packages.find(p=>p.role==="component"),rt=receipt.packages.find(p=>p.role==="runtime"),binding=hostPublicHash(ir),review=route==="reviewed"?pythonRackPins.reviewed.ir:null;assert.deepEqual([hash(configuration),hash(imports),importsSource,hash(ir),hash(ev)],[pin.config,pythonRackPins.imports,pythonRackPins.importsSource,pin.ir,pin.elaboration]);checkPythonHostFieldSites(ir);assert.equal(receipt.packages.length,2);assert.deepEqual([p.name,p.version,p.profile,p.requires,rt.name,rt.requires],["lean-meter","2.0.1","native-python-host-v1",[{ecosystem: "pypi",name: "lean-bridge-host-runtime",version: rt.version}],"lean-bridge-host-runtime",[]]);assert.equal(p.artifacts[0].path,"archives/lean_meter-2.0.1-cp"+abi+"-cp"+abi+"-linux_x86_64.whl");assert.equal(p.runtimeIdentity,rt.runtimeIdentity);assert.deepEqual(manifest,{schemaVersion: 1,profile: p.profile,component: ir.component,packages: receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: p.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.hostImportsSourceSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,pin.config,importsSource,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);assert.deepEqual([ev.selection.hostModule,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources,ev.selection.synchronousIO,ev.selection.pythonTaskObjects],["LeanBridge.Host.Python",[],[],[],undefined,undefined]);assert.deepEqual(Object.keys(c.python).sort(),["command","sha256","version"]);assert.equal(c.python.version,"Python "+pythonFloors[abi]);for(const h of [c.python.command,c.python.sha256])assert.match(h,/^[a-f0-9]{64}$/u);const archives=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]));for(const a of Object.values(archives))
	{assert.match(a.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);}assert.deepEqual(c,{product,abi,route,pass,author: c.author,output: c.output,targets: ["pypi"],cache: {policy: "off",directory: null},python: c.python,tree: pin.tree,snapshot: pin.snapshot,review,importsSource,config: pin.config,manifest: hash(manifest),binding,receipt: hash(receipt),elaboration: pin.elaboration,archives});for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Rack compiler root");roots.add(id);}
}
/**
 * Read the real compiler return, selected interpreter and every native output file before removing the source.
 *
 * @param options - Actual immutable compiler invocation.
 * @param built - Its actual return value.
 * @param data - Actual configuration and output files from this invocation.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or independent reviewed author.
 * @param pass - First or second cold build.
 * @param roots - Previously observed compiler roots.
 */
export async function capturePythonRackBuild(options,built,data,abi,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),python=await realpath(options.environment.LEAN_BRIDGE_PYTHON);assert.equal(options.lakeSnapshot?.sha256,pythonRackPins[route].snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["pypi"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});for(const [path,value] of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"native-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"binding-ir.json"),data.ir],[join(output,"host-export-evidence.json"),data.elaboration]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));assert.equal(sha256(await readFile(join(author,"lean-bridge.hosts.json"))),data.importsSource);if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"public.binding-ir.json"))),pythonRackPins.reviewed.ir);const c={product,abi,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,python: {command: sha256(python),sha256: sha256(await readFile(python)),version: execFileSync(python,["--version"],{encoding: "utf8"}).trim()},tree: pythonRackPins[route].tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed"?pythonRackPins.reviewed.ir:null,importsSource: data.importsSource,config: hash(data.configuration),manifest: hash(data.manifest),binding: hostPublicHash(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkPythonRackCapture(c,data,roots);return c;
}
/**
 * A reordered field review must fail semantic source reconciliation using its own actual newly captured source/Lake snapshot.
 *
 * @param r - Actual failed compiler invocation and absent-release observation.
 * @param roots - Previously used positive and negative source/output roots.
 */
export function checkPythonRackRefusal(r,roots)
{
	assert.ok(pythonRackAbis.includes(r.abi));assert.deepEqual(r,{product,abi: r.abi,route: "reviewed",author: r.author,output: r.output,targets: ["pypi"],cache: {policy: "off",directory: null},python: r.python,...pythonRackRefusalPins,error: {name: "CanonicalBuildError",code: "host-export-contract-mismatch",message: "Reviewed API differs from compiled host exports, effects, ownership, or import identity"},noRelease: true});assert.deepEqual(Object.keys(r.python).sort(),["command","sha256","version"]);assert.equal(r.python.version,"Python "+pythonFloors[r.abi]);for(const h of [r.python.command,r.python.sha256])assert.match(h,/^[a-f0-9]{64}$/u);for(const id of [r.author,r.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Rack refusal source/output");roots.add(id);}
}

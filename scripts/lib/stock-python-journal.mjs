/** @file Reopen complete Journal/runtime wheels and independently regenerate their Python public adapters and identities. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reconcileHostExports} from "../../src/analyze/host-export-model.mjs";
import {generatePythonHostExtension} from "../../src/backends/python/host-exports.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {inspectPythonHostWheels} from "./candidate-python-immediate-archive.mjs";
import {checkJournalSites} from "./rust-journal-contract.mjs";
const hash=v=>sha256(canonicalJson(v));
export const pythonJournalStockTools={
	"311": {python: "025082389dc66a99b7706012489dddf467106bf3d0ec5d52af5c118ecbd63c0e",pythonLibrary: "995eccc4f42fe3ef70490298bfbe4f04151049a9368f80423bd3db5b9eadc581"}
	, "312": {python: "869ff4b1d2d51e48d4b8cbba2decabccf5a4dc1c57c3890079dd486070eb6dff",pythonLibrary: "6b550ef114fe0c5ee457943b834a5bbb5d7c91917985d147b8e41be8ac8d297e"}
};
export const pythonJournalBoundaryLine='{"counts": [0, 4294967295, 0, 7], "io_errors": 2, "recovered": 7, "rejected": 4, "typed": 8, "unicode_rejected": true, "wrong_thread": true}\n';
/**
 * Verify the ABI, complete wheel namespace, runtime loader and source-derived public interface.
 *
 * @param handoff - Exact ABI-specific component/runtime handoff.
 * @param data - Independently read author configuration, receipt, IR and elaboration.
 * @param abi - CPython 311 or 312.
 * @param route - Ordinary or independently reviewed author.
 */
export async function openStockPythonJournal(handoff,data,abi,route)
{
	const {fact,packages}=await inspectPythonHostWheels(handoff,route,abi,{profile: "native-python-io-v1",name: "lean-journal",version: "1.0.0",checkSites: ir=>{checkJournalSites(ir);return ir.declarations.map(d=>({id: d.id,resultMode: d.resultMode,failure: d.failure}));}}),{configuration,receipt,ir,elaboration: ev}=data;assert.deepEqual(receipt.packages,packages);assert.equal(hash(configuration),ev.configurationSha256);assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources,ev.hostImportsSourceSha256],[true,[],[],[],null]);const reconstructed=reconcileHostExports({ir: null,owned: [],component: ir.component,metadata: ev.metadata,selection: ev.selection,review: ev.reviewedSourceSha256?{source: canonicalJson(ir)}:null});assert.deepEqual(reconstructed.api,ir);const inventories={},members={},libraries={};for(const p of packages)
	{
		const files=readClosedPackageZip(await readFile(join(handoff,p.artifacts[0].path)));members[p.role]=files;inventories[p.role]=Object.fromEntries([...files].map(([n,b])=>[n,{bytes: b.length,sha256: sha256(b)}]));for(const [path,b] of files)if(path.endsWith(".so"))
		{validateNativeElf(b);libraries[path]={bytes: b.length,sha256: sha256(b)};}
	}
	const runtime=packages.find(p=>p.role==="runtime"),component=packages.find(p=>p.role==="component"),rt=members.runtime,app=members.component,loader=await readFile(new URL("../../src/backends/python/host-runtime.py",import.meta.url));assert.deepEqual(rt.get("lean_bridge_host_runtime/__init__.py"),loader);assert.equal(runtime.version,"1+"+runtime.runtimeIdentity+"."+sha256(loader));const rtRaw=rt.get("lean_bridge_host_runtime/runtime.json"),rtManifest=JSON.parse(rtRaw);assert.equal(rtRaw.toString(),canonicalJson(rtManifest));assert.equal(sha256(rtRaw),runtime.runtimeIdentity);assert.equal(component.runtimeIdentity,runtime.runtimeIdentity);for(const [path,id] of Object.entries(rtManifest.files).filter(([n])=>n.startsWith("lib/")))
	{assert.deepEqual(inventories.runtime["lean_bridge_host_runtime/"+path],id);}
	const raw=app.get("lean_journal/host-component.json"),m=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(m));assert.deepEqual(m.entries,reconstructed.entries);assert.deepEqual([m.schemaVersion,m.module,m.tag,m.binary,m.hostImportsSha256],[1,"Journal","cp"+abi+"-cp"+abi+"-linux_x86_64","_native.cpython-"+abi+"-x86_64-linux-gnu.so",null]);assert.deepEqual(m.sourceIdentity,[{module: "Journal",sha256: "95d47520a1fafa7b9a0f874c1d5146d33c590441c51fe0f553aea615616a4f9a"}]);const config={ir: null,module: "Journal",entries: reconstructed.entries,runtimeIdentity: component.runtimeIdentity,callbackContract: ir,modules: configuration.modules,synchronousIO: true,pythonTaskObjects: false},skeleton=generatePythonHostExtension({...config,componentIdentity: "0".repeat(64)}),identity=hash({sourceTreeSha256: receipt.source.treeSha256,skeleton,tag: m.tag,runtimePackageVersion: runtime.version,provenance: ev});assert.equal(m.componentIdentity,identity);const generated=generatePythonHostExtension({...config,componentIdentity: identity}),initializer='from lean_bridge_host_runtime import _verify\nfrom hashlib import file_digest as _digest\nfrom pathlib import Path as _Path\n_runtime = _verify("'+component.runtimeIdentity+'")\nwith (_Path(__file__).parent / "'+m.binary+'").open("rb") as _binary:\n    if _digest(_binary, "sha256").hexdigest() != "'+m.binarySha256+'":\n        raise ImportError("compiled Lean component identity differs")\n'+generated.python+'\nif not _native._matches_runtime(*_runtime):\n    raise ImportError("extension resolved a different Lean runtime")\ndel _runtime\n';assert.deepEqual(app.get("lean_journal/__init__.py"),Buffer.from(initializer));assert.deepEqual(app.get("lean_journal/__init__.pyi"),Buffer.from(generated.stub));assert.deepEqual(app.get("lean_journal/host_types.py"),Buffer.from(generated.types));assert.deepEqual(app.get("lean_journal/py.typed"),Buffer.alloc(0));
	const componentDist="lean_journal-1.0.0.dist-info",runtimeDist="lean_bridge_host_runtime-"+runtime.version+".dist-info";assert.deepEqual([...app.keys()].sort(),["__init__.py","__init__.pyi",m.binary,"binding-ir.json","elaboration.json","host_types.py","host-component.json","py.typed"].map(n=>"lean_journal/"+n).concat(["METADATA","RECORD","WHEEL","licenses/LeanBridge-LICENSE"].map(n=>componentDist+"/"+n)).sort());assert.deepEqual([...rt.keys()].sort(),["__init__.py","runtime.json","lib/libleanshared.so","lib/liblean_bridge_native.so"].map(n=>"lean_bridge_host_runtime/"+n).concat(["METADATA","RECORD","WHEEL","licenses/LeanBridge-LICENSE","licenses/Lean-LICENSE","licenses/Lean-LICENSES"].map(n=>runtimeDist+"/"+n)).sort());assert.deepEqual(Object.keys(libraries).sort(),["lean_journal/"+m.binary,"lean_bridge_host_runtime/lib/libleanshared.so","lean_bridge_host_runtime/lib/liblean_bridge_native.so"].sort());return {facts: {fact,componentIdentity: identity,manifest: sha256(raw),generated: hash(generated),loader: sha256(loader),libraries},files: inventories};
}
/**
 * Reconstruct pip's installed payload and RECORDs from independently opened archives, never reported file hashes.
 *
 * @param opened - Complete independently authenticated ABI-specific wheel inventories.
 * @param component - Installed component module namespace.
 */
export function pythonJournalInstalledFiles(opened,component="lean_journal")
{
	assert.match(component,/^[a-z][a-z_]*$/u);const published={...opened.files.component,...opened.files.runtime},files={...published},records=Object.keys(published).filter(n=>n.endsWith(".dist-info/RECORD"));assert.equal(records.length,2);
	for(const record of records)
	{
		const installer=Buffer.from("pip\n");files[record.replace(/RECORD$/u,"INSTALLER")]={bytes: installer.length,sha256: sha256(installer)};if(record.startsWith(component+"-"))files[record.replace(/RECORD$/u,"REQUESTED")]={bytes: 0,sha256: sha256(Buffer.alloc(0))};
	}
	for(const record of records)
	{
		const prefix=record.slice(0,record.indexOf("/")+1),module=record.startsWith(component+"-")?component+"/":"lean_bridge_host_runtime/",text=Object.keys(files).filter(n=>n.startsWith(prefix)||n.startsWith(module)).sort().map(n=>n===record?n+",,":n+",sha256="+Buffer.from(files[n].sha256,"hex").toString("base64url")+","+files[n].bytes).join("\r\n")+"\r\n";files[record]={bytes: Buffer.byteLength(text),sha256: sha256(text)};
	}return files;
}
/**
 * Join actual ABI/dependency selection, closed inventories and both relocated public callers to the reopened wheels.
 *
 * @param stock - Actual stock interpreter and pip observations.
 * @param opened - Independently reopened wheels indexed by both required ABIs.
 * @param sources - Actual immutable producer and additional verifier caller hashes.
 * @param route - Ordinary or separately reviewed author.
 */
export function checkStockPythonJournal(stock,opened,sources,route)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.deepEqual(Object.keys(opened).sort(),["311","312"]);const callers={original: sources["tests/fixtures/native-sync-io-clients/consumer.py"],boundary: sources["verifier:boundary.py"],observe: sources["verifier:observe.py"]};assert.equal(callers.original,"24e2400c59d7f1f9f0b1f22f74a087a75369796f6aab57c8f7f005a4b81a9d0b");for(const h of Object.values(callers))assert.match(h,/^[a-f0-9]{64}$/u);
	const archives=new Map(),floors=[];for(const abi of ["311","312"])
	{
		const o=opened[abi],selected=["component","runtime"].map(role=>{
			const p=o.facts.fact.packs[role],a={name: p.name,version: p.version,file: basename(p.artifact.path),sha256: p.artifact.sha256,requested: role==="component"};if(archives.has(a.file))assert.deepEqual(archives.get(a.file),a);else archives.set(a.file,a);return a;
		}),libraries=Object.fromEntries(Object.entries(o.facts.libraries).map(([n,v])=>[n,v.sha256])),tools=pythonJournalStockTools[abi],observed={libraries,pythonLibrary: tools.pythonLibrary,api: "lean_journal/__init__.py",runtime: "lean_bridge_host_runtime/__init__.py"},programs={original: {caller: callers.original,stdout: "",state: "closed",observed},boundary: {caller: callers.boundary,stdout: pythonJournalBoundaryLine,state: "closed",observed}};
		floors.push({abi,version: abi==="311"?"Python 3.11.18":"Python 3.12.16",...tools,pip: "26.3.1",requested: ["lean-journal==1.0.0"],selected,files: pythonJournalInstalledFiles(o),sourceRemoved: true,observations: {installed: programs,relocated: programs}});
	}
	assert.equal(archives.size,3);assert.deepEqual(stock,{image: "sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",route,callers,archives: [...archives.values()].sort((a,b)=>a.file.localeCompare(b.file,"en")),floors});
}

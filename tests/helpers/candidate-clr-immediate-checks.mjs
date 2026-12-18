/** @file Reject cached or unrelated Dials builds in CLR evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {sha256} from "../../src/capsule/node.mjs";
import {clrDialsPackage,checkClrDialsObservations} from "../../scripts/lib/candidate-clr-immediate-install.mjs";
import {clrDialsBinaryDigest,checkClrDialsInstall} from "../../scripts/lib/candidate-clr-dials-archive.mjs";
import {recordManagedDialsCompiler,repairedManagedDialsReview,checkManagedDialsCompiler} from "../../scripts/lib/repaired-managed-dials-build.mjs";
import {canonicalJson} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
const clients=Object.fromEntries([["InstalledCursor.cs","native-immediate-cursor"],["Audit.cs","dotnet-sync-io"],["Boundary.cs","candidate-clr-immediate"]].map(([n,d])=>[n,readFileSync(new URL("../fixtures/"+d+"/"+n,import.meta.url))]));
test("Dials repaired compiler evidence rejects reused roots, cached builds and unrelated manifests",async()=>{
	const tmp=await mkdtemp(join(tmpdir(),"dials-capture-control-")),hash=v=>sha256(canonicalJson(v));
	try
{
		const ir=await repairedManagedDialsReview(),binding=hashBindingIr(ir),tree=sha256("source tree"),runtime=sha256("runtime"),cfg={schemaVersion: 1};
		const project=join(tmp,"project"),output=join(tmp,"result");await mkdir(project);await mkdir(output);
		const p={runtimeIdentity: runtime,artifacts: [{path: "archives/Acme.Dials.1.0.0.nupkg",sha256: sha256("archive")}]};
		const receipt={source: {treeSha256: tree},packages: [p],profiles: [{id: "native-dotnet-io-v1",bindingIrSha256: binding,runtimeIdentity: runtime}]};
		const manifest={schemaVersion: 1,profile: "native-dotnet-io-v1",component: ir.component,packages: [p],configurationSha256: hash(cfg),nativeRuntimeIdentity: runtime,bindingIrSha256: binding,reviewedBindingIrSha256: binding};
		const save=(root,path,obj)=>writeFile(join(root,path),canonicalJson(obj));
		await save(project,"lean-bridge.exports.json",cfg);await save(project,"dials.binding-ir.json",ir);
		await save(output,"package-set-receipt.json",receipt);await save(output,"native-release.json",manifest);
		const options={projectRoot: project,outputRoot: output,targets: ["nuget"],cache: {policy: "off",directory: null}};
		const built={...manifest,project,output,targets: ["nuget"]};
		const args={target: "nuget",options,built,route: "reviewed-ir",pass: "first",tree,receipt,receiptSha256: hash(receipt),ir,ev: {sourceTreeSha256: tree,reviewedSourceSha256: hash(ir)},cfg,roots: new Set()};
		const capture=await recordManagedDialsCompiler(args);
		const replay={...args,roots: new Set()};checkManagedDialsCompiler(capture,replay);
		assert.throws(()=>checkManagedDialsCompiler(capture,replay),/reused compiler/u);
		for(const changed of [{author: capture.output},{pass: "second"},{config: hash(ir)},{receipt: hash(manifest)},{review: null},{archives: []}])
			assert.throws(()=>checkManagedDialsCompiler({...capture,...changed},{...args,roots: new Set()}));
		assert.deepEqual([capture.author,capture.output,capture.manifest,capture.receipt,capture.review],[sha256(project),sha256(output),hash(manifest),hash(receipt),hash(ir)]);
		await assert.rejects(recordManagedDialsCompiler({...args,pass: "second"}),/reused compiler/u);
		for(const change of [{options: {...options,cache: {policy: "use",directory: null}}},{built: {...built,project: output}},{receiptSha256: hash(manifest)},{route: "ordinary-source"},{cfg: {}}])
			await assert.rejects(recordManagedDialsCompiler({...args,...change,roots: new Set()}));
}finally
{await rm(tmp,{recursive: true});}
});
test("the C# Dials consumer must install the exact NuGet component with its embedded runtime",()=>{
	const p={role: "component",target: "nuget",ecosystem: "nuget",profile: "native-dotnet-io-v1",name: "Acme.Dials",version: "1.0.0",runtimeDelivery: "embedded",requires: [],artifacts: [{path: "archives/Acme.Dials.1.0.0.nupkg",sha256: sha256("pkg"),bytes: 20}]};
	assert.deepEqual(clrDialsPackage([p]),p);
	for(const bad of [[p,p],[{...p,requires: ["runtime"]}],[{...p,profile: "native-dotnet-task-v1"}],[{...p,artifacts: [{...p.artifacts[0],path: "archives/other.nupkg"}]}]])assert.throws(()=>clrDialsPackage(bad));
});
test("C# distinguishes exhaustion, projected Unit values, a typed error, and cleanup on process exit",()=>{
	const h=n=>sha256(clients[n]),out=(stdout)=>({stdout,state: "closed"});
	const v={original: {client: sha256("original"),deps: sha256("deps"),sources: {"InstalledCursor.cs": h("InstalledCursor.cs"),"Audit.cs": h("Audit.cs")},runs: {ordinary: out("7 opens, 11 pulls, 7 closes"),shutdown: out("")}}
		, boundary: {client: sha256("boundary"),deps: sha256("deps"),sources: {"Boundary.cs": h("Boundary.cs")},runs: {boundary: out("empty:False\nunits:True,True\nDials.checked:factory\nitem:0\nDials.checkedNext:step:exhausted=True\nrecovered:0,1\ncounts:40904")}}};
	checkClrDialsObservations(v,{clients});
	const archive={package: {artifacts: [{sha256: h("Audit.cs")}]},inner: h("InstalledCursor.cs"),assembly: {"LeanBridge.Dials.dll": h("Audit.cs")},native: {"runtimes/linux-x64/native/libleanshared.so": h("Boundary.cs")}};
	const install={sdk: "8.0.424",versions: {"host/fxr": "8.0.30","shared/Microsoft.NETCore.App": "8.0.30"},host: "288647045e707e5f1bdb1123049f41bbbe676431ecfbcd42fe9ae7a6ec4e9faf",archive: archive.package.artifacts[0].sha256,inner: archive.inner,entry: "LeanBridge.Dials",assembly: archive.assembly,native: archive.native,project: "bf6fb12367350246ecb1feac0fc2e4d5752db2658e221cb7adaa969f602c465f",observations: v};
	checkClrDialsInstall(install,archive,{clients});
	for(const change of [i=>{i.versions.sdk="8.0.424";},i=>{i.native={};},i=>{i.assembly={};},i=>{i.archive=i.inner;},i=>{i.host=i.project;}])
{
		const bad=structuredClone(install);change(bad);assert.throws(()=>checkClrDialsInstall(bad,archive,{clients}));
}
	for(const mutate of [
		x=>{x.original.runs.shutdown.state="open";}
		, x=>{x.boundary.runs.boundary.stdout=x.boundary.runs.boundary.stdout.replace("units:True,True","units:");}

		, x=>{x.boundary.sources["Boundary.cs"]=h("InstalledCursor.cs");}
		, x=>{x.boundary.client=x.original.client;}
		, x=>{delete x.original.runs.ordinary;}]){
		const bad=structuredClone(v);mutate(bad);assert.throws(()=>checkClrDialsObservations(bad,{clients}));
		}
});
test("the NuGet machine payloads must contain a PE signature and Linux x86-64 shared objects",()=>{
	const elf=Buffer.alloc(64),pe=Buffer.alloc(128);Buffer.from([127,69,76,70,2,1]).copy(elf);elf.writeUInt16LE(3,16);elf.writeUInt16LE(62,18);
	pe.write("MZ");pe.writeUInt32LE(96,60);pe.writeUInt32LE(0x4550,96);
	assert.equal(clrDialsBinaryDigest(elf,"shared"),sha256(elf));assert.equal(clrDialsBinaryDigest(pe,"assembly"),sha256(pe));
	for(const offset of [0,4,5,16,18])
{const b=Buffer.from(elf);b[offset]^=1;assert.throws(()=>clrDialsBinaryDigest(b,"shared"));}
	for(const offset of [0,60,96])
{const b=Buffer.from(pe);b[offset]^=1;assert.throws(()=>clrDialsBinaryDigest(b,"assembly"));}
});

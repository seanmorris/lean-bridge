/** @file Authenticate the managed Ticket contract and native cursor inside the original NuGet archive. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {checkDialsTicket} from "./candidate-dials.mjs";
import {clrDialsPackage,checkClrDialsObservations} from "./candidate-clr-immediate-install.mjs";
export const clrDialsProducer={verifier: "3014b3cb7eae84168cea783dbf5f8660567160da",run: 48376742217,job: 148563413232};
const sdk="8.0.424",entry="LeanBridge.Dials",prefix="runtimes/linux-x64/native/",meta="lean-bridge/package-receipt.json";
/**
 * Hash the selected Dials binary using its expected format.
 *
 * @param b - Bytes of the file under inspection.
 * @param kind - Selected case or artifact type.
 */
export function clrDialsBinaryDigest(b,kind)
{
	if(kind==="shared")
	{
		assert.deepEqual([...b.subarray(0,6)],[127,69,76,70,2,1]);
		assert.deepEqual([b.readUInt16LE(16),b.readUInt16LE(18)],[3,62]);
	}else
	{
		assert.equal(kind,"assembly");assert.equal(b.subarray(0,2).toString(),"MZ");
		assert.equal(b.readUInt32LE(b.readUInt32LE(60)),0x4550);
	}
	return sha256(b);
}
/**
 * Inspect the CLR Dials package and its binding metadata.
 *
 * @param dir - Working directory for the selected host.
 * @param receipt - Authenticated package receipt.
 * @param ir - Public binding IR for this author route.
 * @param ev - Elaboration evidence for the public declarations.
 */
export async function readClrDialsPackage(dir,receipt,ir,ev)
{
	const p=clrDialsPackage(receipt.packages),[a]=p.artifacts,bytes=await readFile(join(dir,a.path));assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);
	const files=readClosedPackageZip(bytes),get=k=>{assert.ok(files.has(k),k);return files.get(k);};
	const json=k=>{const b=get(k),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
	const m=json(meta),stamp=checkDialsTicket(ir),contract="LeanBridge.ResourceV1.H"+stamp,bind=hashBindingIr(ir);
	assert.equal(sha256(canonicalJson(ir)),"d033d80af9149e237ea5101b533977acf79cd3c86643d821f8753968ccdc8af1");
	assert.deepEqual([receipt.component,receipt.source,receipt.profiles],[ir.component,{treeSha256: ev.sourceTreeSha256},[{id: p.profile,bindingIrSha256: bind,runtimeIdentity: p.runtimeIdentity}]]);
	assert.deepEqual([m.schemaVersion,m.kind,m.name,m.version,m.profile,m.component,m.sourceTreeSha256,m.bindingIrSha256,m.runtimeIdentity,m.assembly,m.namespace,m.resourceContracts,m.sdk,m.glibcMinimumVersion,m.hostDomain],
		[1,"lean-bridge-native-dotnet-io",p.name,p.version,p.profile,ir.component,ev.sourceTreeSha256,bind,p.runtimeIdentity,entry,entry,[contract],sdk,"2.38",undefined]);
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),meta].sort());
	for(const [k,f] of Object.entries(m.files))
	{const b=get(k);assert.deepEqual(f,{bytes: b.length,sha256: sha256(b)},k);}
	assert.deepEqual(json("lean-bridge/binding-ir.json"),ir);assert.deepEqual(json("lean-bridge/elaboration.json"),ev);
	const nuspec=get(p.name+".nuspec").toString();assert.ok(nuspec.includes("<id>Acme.Dials</id><version>1.0.0</version>"));
	assert.deepEqual(Array.from(nuspec.matchAll(/<dependencies>(.*?)<\/dependencies>/gsu),v=>v[1]),['<group targetFramework="net8.0" />']);
	const runtime=json("lean-bridge/runtime.json");assert.equal(sha256(canonicalJson(runtime)),p.runtimeIdentity);
	const {id,library}=m.resourceLedger;assert.match(id,/^[a-f0-9]{64}$/u);assert.equal(library,"liblb_task_resources_"+id+".so");
	const names=[library,"liblbc_acme_dials.so","liblean_bridge_native.so","libleanshared.so"].map(n=>prefix+n);
	assert.deepEqual([...files.keys()].filter(n=>n.startsWith("runtimes/")).sort(),names.sort());
	const native=Object.fromEntries(names.map(n=>[n,clrDialsBinaryDigest(get(n),"shared")]));
	assert.equal(m.resourceLedger.sha256,native[prefix+library]);for(const n of ["liblean_bridge_native.so","libleanshared.so"])assert.equal(native[prefix+n],runtime.files["lib/"+n].sha256);
	const dlls=[entry,contract].map(n=>n+".dll");assert.deepEqual([...files.keys()].filter(n=>n.endsWith(".dll")).sort(),dlls.map(n=>"lib/net8.0/"+n).sort());
	const assembly=Object.fromEntries(dlls.map(n=>[n,clrDialsBinaryDigest(get("lib/net8.0/"+n),"assembly")]));
	return {package: p,inner: sha256(get(meta)),assembly,native};
}
/**
 * Compare the installed Dials assembly and native libraries with the release.
 *
 * @param i - Installation observations for the CLR client.
 * @param options - Package contents extracted from the Dials release.
 * @param options.package - Release package entry.
 * @param options.inner - Embedded package metadata.
 * @param options.assembly - Published assembly used for the negative compilations.
 * @param options.native - Native libraries from the release.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkClrDialsInstall(i,{package: p,inner,assembly,native},inputs)
{
	checkClrDialsObservations(i.observations,inputs);
	assert.deepEqual(i,{
		sdk
		, versions: {"host/fxr": "8.0.30","shared/Microsoft.NETCore.App": "8.0.30"}
		, host: "288647045e707e5f1bdb1123049f41bbbe676431ecfbcd42fe9ae7a6ec4e9faf"
		, archive: p.artifacts[0].sha256
		, inner
		, entry
		, assembly
		, native
		, project: "bf6fb12367350246ecb1feac0fc2e4d5752db2658e221cb7adaa969f602c465f"
		, observations: i.observations});
}

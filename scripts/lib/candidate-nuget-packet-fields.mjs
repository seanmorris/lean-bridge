/** @file Match the installed CLR assembly and its runtime-only consumers to the reviewed packet API. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr,nativeAliasSignatures} from "../../tests/helpers/native-alias-fixture.mjs";
import {cVariantReviewedIr,cVariantSignatures} from "../../tests/helpers/c-variant-fixture.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";
import {readTrialJson} from "./candidate-trial-handoff.mjs";
import {nugetPacketFixtures} from "./candidate-nuget-corpus.mjs";
export const nugetPacketPins={
	aliases: ["83d7a27f8e0e79372160eec2fbf1743e67d625ecde9d845d08499a4a3e9d23cd","e753c68c60db97e13034bdba1c553c9b5f479d838130feb848108c4d8b0d7621","8a07c16756e51947d2e72185186dfde2c0c8f826585bc70e055fd1b1ba43705e"]
	, variants: ["ca8df2d4bd6cca085c7b2b89e97421fa28ac22ef91f02864b3ea586e1de96d64","d1c7a54664e8a7bb0f7abb07fe5a76a10f102e13ed31b96e3941655741b42741","3522e7bba43701283e5799d85f6e6f243ac66d147b310143b6d37d686d556bc4"]
};
/**
 * Check Packet members in the generated C# interface.
 *
 * @param suite - Selected application or signature suite.
 * @param ir - Public binding IR for this author route.
 * @param source - Original source or archive input.
 */
export function clrPacketMembers(suite,ir,source)
{
	assert.ok(Object.hasOwn(nugetPacketFixtures,suite));const alias=suite==="aliases";
	const terms=alias?["var packet = new Packet(41,","Packet changed = Api.ChangePacket(packet); Same(changed, packet with { Count = 42 });","Same(property.GetValue(a)!, property.GetValue(b)!);","Reject<ArgumentNullException>(() => Api.ChangePacket(null!))"]
		:["new Packet(cases[2], events","Call(() => Api.EchoNested(nested))","Same(property.GetValue(actual), property.GetValue(expected))","Same(copied.Value.Events[0], new SignalIdle())","!ReferenceEquals(copied.Value.Events, packet.Events)","new Packet(new SignalIdle(), Array.Empty<Signal>()"];
	for(const term of terms)assert.ok(source.includes(term),term);
	return alias?[containerMemberContract(ir,suite)]:variantPacketFields(ir);
}
/**
 * Match Packet launches to the NuGet application trace.
 *
 * @param suite - Selected application or signature suite.
 * @param row - Recorded observations for one author route.
 * @param trace - Recorded launch and application observations.
 */
export function clrPacketLaunches(suite,row,trace)
{
	const prefix=suite==="aliases"?"alias":"variant",checks=row.checks;
	assert.ok(Number.isSafeInteger(checks)&&checks>(suite==="aliases"?3000:100000));
	assert.equal(trace.route,row.path);assert.equal(trace.receipt,row.receiptSha256);
	assert.deepEqual(trace.sdkList,{code: 0,stdout: "",stderr: ""});
	assert.deepEqual(trace.launches,Array(2).fill({code: 0,stdout: prefix+"-dotnet-ok:"+checks+"\n",stderr: ""}));
	assert.equal(trace.application,row.installed.deployment["Consumer.dll"].sha256);assert.match(trace.runtime,/^[a-f0-9]{64}$/u);
}
/**
 * Verify the NuGet Packet archive and author inputs.
 *
 * @param suite - Selected application or signature suite.
 * @param folder - Working directory for the trial.
 * @param archivePath - Location of the published archive.
 * @param model - Binding model emitted for this route.
 * @param row - Recorded observations for one author route.
 * @param cfg - Export configuration for this package.
 * @param configReview - Configuration for the independently reviewed binding.
 */
export async function nugetPacketFacts(suite,folder,archivePath,model,row,cfg,configReview)
{
	const alias=suite==="aliases",ns="LeanBridge."+nugetPacketFixtures[suite][1],rev=row.path==="reviewed-ir",review=(alias?nativeAliasReviewedIr:cVariantReviewedIr)();
	const dir=join(folder,row.path),pins=nugetPacketPins[suite],prefix=alias?"alias":"variant";
	const caller=(await readFile(new URL("../../tests/fixtures/"+prefix+"-consumers/dotnet.cs",import.meta.url))).toString();
	const invalid=await readFile(new URL("../../tests/fixtures/"+prefix+"-consumers/dotnet-invalid.json",import.meta.url));
	assert.deepEqual([await readFile(join(folder,"test.sha256"),"utf8"),sha256(caller),sha256(invalid)],[pins[0]+"\n",pins[1],pins[2]]);
	const fields=clrPacketMembers(suite,model.bindingIr,caller);assert.deepEqual(fields,clrPacketMembers(suite,review,caller));
	const exports=(alias?nativeAliasSignatures:cVariantSignatures()).map(d=>d.name);
	assert.deepEqual(cfg,{schemaVersion: 1,modules: alias?["Aliases"]:["Variants","Variants.Extra"],targets: {nuget: {name: row.packages[0].name,version: "1.0.0"}},...rev?{}:{exports}});
	if(rev)
	{assert.equal(configReview.path,"reviewed.binding-ir.json");assert.deepEqual(await readTrialJson(join(dir,configReview.path)),review);}
	const trace=await readTrialJson(join(dir,"runtime-launches.json"));clrPacketLaunches(suite,row,trace);
	assert.equal(row.consumerSha256,sha256(caller));const i=row.installed;
	assert.deepEqual(i.rejected,JSON.parse(invalid).map(({name,statement,code})=>({name,sourceSha256: sha256("using "+ns+"; static class Invalid { static void Test() { "+statement+" } }"),codes: [code]})));
	const zip=readClosedPackageZip(await readFile(archivePath)),get=n=>{assert.ok(zip.has(n),n);return zip.get(n);};
	const manifest="lean-bridge/package-receipt.json",raw=get(manifest),m=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(m));assert.equal(sha256(raw),i.packageReceiptSha256);
	assert.deepEqual([...zip.keys()].sort(),[manifest,...Object.keys(m.files)].sort());
	for(const [n,d] of Object.entries(m.files))
	{const b=get(n);assert.deepEqual(d,{bytes: b.length,sha256: sha256(b)},n);}
	assert.deepEqual([m.kind,m.namespace,m.assembly,m.glibcMinimumVersion,m.sourceIdentity,m.bindingIrSha256,m.runtimeIdentity],["lean-bridge-ordinary-nuget-package",ns,ns,"2.38",model.sourceIdentity,model.bindingIrSha256,row.packages[0].runtimeIdentity]);
	const dll="lib/net8.0/"+ns+".dll";assert.equal(get(dll).readUInt16LE(0),0x5a4d);assert.deepEqual(i.deployment[ns+".dll"],m.files[dll]);
	const native=members=>Object.fromEntries(Object.entries(members).filter(([n])=>n.startsWith("runtimes/")));
	assert.ok(Object.keys(native(m.files)).length>=3);assert.deepEqual(native(i.deployment),native(m.files));
	assert.equal(sha256(get("lean-bridge/dotnet/src/"+ns+"/Api.cs")),row.faults.apiSourceSha256);
	assert.ok(row.faults.releaseAssemblyUnchanged&&row.faults.isolatedInstrumentedProjection&&row.faults.checks>100&&row.faults.partialInputChecks===64);
	if(alias)
	{assert.equal(i.aliases.length,27);assert.equal(i.manifestSha256,sha256(get("lean-bridge/dotnet/binding-manifest.json")));assert.equal(i.xmlSha256,sha256(get("lib/net8.0/"+ns+".xml")));assert.equal(i.rejectionSourceSha256,pins[2]);}
	else
	{assert.deepEqual(row.installedFiles,m.files);assert.equal(row.rejectionSourceSha256,pins[2]);assert.equal(row.nativeFaults.realLeanExecution,true);}
	return {fields,launches: trace.launches,sdkList: trace.sdkList,runtimeHost: trace.runtime,publicApi: row.faults.apiSourceSha256,native: native(m.files)};
}

/** @file Bind installed direct-proof C# calls to the original NuGet archive and its build SDK. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { inspectFinContainerEdgeDotnetArchive } from "../../tests/helpers/fin-container-edge-dotnet-closure.mjs";

const archive="archives/DirectProofErasure.Api.1.0.0.nupkg", sdk="8.0.424", assembly="LeanBridge.Directprooferasure";
const digest=value=>assert.match(value,/^[a-f0-9]{64}$/u);

/**
 * Check the receipt join without assuming the SDK version is the CLR version.
 *
 * @param record - Original package and installed C# observations.
 * @param build - Independently reproduced package facts.
 * @param route - Ordinary or reviewed source.
 */
export function checkDotnetProof(record,build,route)
{
	const {observation: item}=record;
	assert.deepEqual(build.archives,{[archive]: record.archiveSha256}); digest(record.archiveSha256);
	assert.equal(record.sdk,sdk); assert.equal(record.component,build.nativeComponentReceiptSha256);
	assert.equal(record.ir,build.bindingIrSha256); assert.equal(record.memberSet,item.packageFileSetSha256);
	assert.equal(record.innerReceipt,item.receiptSha256);
	for(const key of ["assembly","innerReceipt","memberSet","runtimeIdentity"]) digest(record[key]);
	for(const key of ["cacheFilesSha256","buildInputsSha256","deployedFilesSha256"]) digest(item[key]);
	assert.equal(record.parameter,route==="ordinary" ? "arg0" : "value");
	assert.equal(item.profile,"dotnet"); assert.equal(item.compilerFreePath,true); assert.equal(item.offlineInstall,true);
	assert.deepEqual([item.runtimeParameters,item.proofSlots,item.checks],[1,0,1005]);
	assert.equal(item.consumerSha256,"bf6627ebf1cfb458a633e1fbef25f0639db9df822fa00feba77e282171990d16");
	assert.equal(item.interpreterSha256,"99eb018192769d9964612afa04914e3c56187d87de1918426c0ade866db467a8");
	assert.deepEqual(item.executions,[{checks: 1005,relocated: false},{checks: 1005,relocated: true}]);
	assert.equal(item.negativeProofArgument.rejected,true); assert.equal(item.negativeProofArgument.relocated,false);
	assert.match(item.negativeProofArgument.diagnostic,/error CS1739: The best overload for 'Keep' does not have a parameter named '_before'/u);
}

/**
 * Reopen every member under the embedded receipt; tie it to the package set,
 * originals on both builds, public signature and deployed observation.
 *
 * @param report - Original, candidate-checked route report.
 * @param records - Authenticated artifact directory.
 * @param log - Exact hosted job log.
 */
export async function dotnetProofRecord(report,records,log)
{
	assert.match(log.toString(),/Z dotnet-install: Installed version is 8\.0\.424\r?$/mu);
	assert.equal(report.receipt.packages.length,1);
	const [pkg]=report.receipt.packages, [file]=pkg.artifacts;
	assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.runtimeDelivery,pkg.requires],["DirectProofErasure.Api","1.0.0","nuget","embedded",[]]);
	assert.equal(pkg.artifacts.length,1); assert.equal(file.path,archive);
	const bytes=await readFile(join(records,"handoff",archive)); assert.equal(bytes.length,file.bytes);
	const {receipt,receiptBytes,members,packageFileSetSha256}=inspectFinContainerEdgeDotnetArchive(bytes,file.sha256);
	assert.equal(receipt.runtimeIdentity,pkg.runtimeIdentity); assert.equal(receipt.assembly,assembly);
	assert.deepEqual(JSON.parse(members.get("lean-bridge/dotnet/global.json")),{sdk: {version: sdk,allowPrerelease: false,rollForward: "disable"}});
	const native=JSON.parse(members.get("lean-bridge/native-dotnet.json"));
	assert.equal(native.sdk,sdk); assert.equal(native.bindingIrSha256,receipt.bindingIrSha256);
	assert.equal(native.evidence.runtimeIdentity,pkg.runtimeIdentity); assert.equal(native.evidence.componentId,report.receipt.component.id);
	for(const [name,hash] of Object.entries(native.evidence.libraries)) assert.equal(sha256(members.get("runtimes/linux-x64/native/"+name)),hash);
	const api=members.get("lean-bridge/dotnet/src/"+assembly+"/Api.cs").toString();
	const signatures=[...api.matchAll(/public static uint Keep\(uint @(\w+)\)/gu)]; assert.equal(signatures.length,1);
	const record={
		archiveSha256: file.sha256, sdk, ir: receipt.bindingIrSha256
		, component: native.evidence.componentReceiptSha256
		, assembly: sha256(members.get("lib/net8.0/"+assembly+".dll"))
		, innerReceipt: sha256(receiptBytes), memberSet: packageFileSetSha256
		, runtimeIdentity: pkg.runtimeIdentity, parameter: signatures[0][1]
		, observation: report.observations[0]
	};
	checkDotnetProof(record,report.builds[0],report.route); return record;
}

/** Independently bind the installed CLR modules and native libraries to the actual NuGet bytes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";

export function checkClrFieldContract(ir){
	assert.equal(ir.schemaVersion,4);const pair=ir.types.find(x=>x.id==="lean:Gauge.Pair");
	assert.deepEqual(pair.fields.map(f=>f.name),["lead","sample","sequence","spare"]);
	assert.deepEqual([pair.kind,pair.representation,pair.aggregate?.ownership],["record","owned","lease"]);
	const member=ir.types.find(x=>x.id==="host:meter.Box");
	assert.deepEqual([member.kind,member.representation,member.host.targets],["resource","identity",["dotnet"]]);
	for(const f of [pair.fields[0],pair.fields[3]])assert.deepEqual([f.type.kind,f.type.id,f.mutability],["named",member.id,"immutable"]);
	const flip=ir.declarations.find(x=>x.source.declaration==="Gauge.flip");
	assert.deepEqual([flip.parameters[0].ownership,flip.result.ownership],["borrow","lease"]);
	return {type:pair.id,fields:["lead","spare"],operation:flip.source.declaration};
}
export async function checkClrFieldArchive(handoff,route,inputs,installed){
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(handoff,"package-set-receipt.json")});
	assert.deepEqual([receipt.packages.length,receipt.profiles.length,receipt.source.treeSha256,result.receiptSha256],[1,1,inputs.history.default[route].tree,installed.receipt]);
	const [p]=receipt.packages,[profile]=receipt.profiles;
	assert.deepEqual([p.name,p.version,p.ecosystem,p.target,p.profile,p.role,p.requires,p.runtimeDelivery],["Workshop.Host","1.0.0","nuget","nuget","native-dotnet-io-v1","component",[],"embedded"]);
	assert.equal(p.artifacts.length,1);const [a]=p.artifacts;
	assert.deepEqual([a.path,a.bytes,a.sha256],["archives/Workshop.Host.1.0.0.nupkg",installed.archiveBytes,installed.archive]);
	assert.equal(installed.restored,a.sha256);
	const files=readClosedPackageZip(await readFile(join(handoff,a.path)));
	const get=k=>{assert.ok(files.has(k),k);return files.get(k);};
	const manifest="lean-bridge/package-receipt.json",inner=JSON.parse(get(manifest));
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(inner.files),manifest].sort());
	for(const [path,m] of Object.entries(inner.files)){const b=get(path);assert.deepEqual(m,{bytes:b.length,sha256:sha256(b)},path);}
	assert.deepEqual([inner.kind,inner.name,inner.version,inner.sdk,inner.sourceTreeSha256,inner.profile,inner.bindingIrSha256,inner.runtimeIdentity],
		["lean-bridge-native-dotnet-io",p.name,p.version,"8.0.424",installed.tree,profile.id,installed.binding,installed.runtime]);
	assert.deepEqual([profile.bindingIrSha256,p.runtimeIdentity,profile.runtimeIdentity],[installed.binding,installed.runtime,installed.runtime]);
	const binding=get("lean-bridge/binding-ir.json"),ir=JSON.parse(binding),elaboration=JSON.parse(get("lean-bridge/elaboration.json"));
	const sites=checkClrFieldContract(ir);assert.equal(hostPublicHash(ir),profile.bindingIrSha256);assert.equal(inner.glibcMinimumVersion,"2.38");
	assert.equal(elaboration.reviewedSourceSha256,route==="ordinary"?null:inputs.reviewedInput);
	if(route==="reviewed")assert.equal(sha256(binding),inputs.reviewedInput);
	assert.equal(sha256(get("lean-bridge/runtime.json")),installed.runtime);
	const assemblies={},native={};for(const [path,b] of files){
		if(path.startsWith("lib/net8.0/")&&path.endsWith(".dll")){assert.equal(b.subarray(0,2).toString(),"MZ");assemblies[basename(path)]=sha256(b);}
		if(path.startsWith("runtimes/linux-x64/native/")&&path.endsWith(".so")){assert.deepEqual(b.subarray(0,4),Buffer.from([127,69,76,70]));native[path]=sha256(b);}
	}
	assert.ok(Object.hasOwn(assemblies,inner.assembly+".dll"));assert.equal(native["runtimes/linux-x64/native/"+inner.hostDomain.library],inner.hostDomain.sha256);
	assert.deepEqual(assemblies,installed.assemblies);assert.deepEqual(native,installed.native);
	return {manifest:sha256(get(manifest)),fileSet:sha256(canonicalJson([...files.keys()].sort())),bindings:sha256(binding),floor:inner.glibcMinimumVersion,sites};
}

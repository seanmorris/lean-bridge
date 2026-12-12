/** @file A NuGet file copied by hand or an incidental framework dependency is not evidence of a named restore. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {nullNugetResolution} from "../scripts/lib/successor-managed-null-nuget.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {successorNugetNullPositions} from "../scripts/lib/successor-managed-null-positions.mjs";

test("both original NuGet restores and the independent consumer must run the same checked package",()=>{
	const path="docs/evidence/successor-c601940/dotnet-host-null-hosted.json";let raw;
	try
	{raw=readFileSync(new URL("../"+path,import.meta.url));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;raw=execFileSync("git",["show","HEAD:"+path]);}
	assert.equal(sha256(raw),"f660348311d020a8ef0740e28a4e556f49ae4126500f327f0f084c4e6defad92");
	const r=JSON.parse(raw);assert.equal(successorNugetNullPositions(r).length,10);
	for(const alter of [
		row=>{row.local.relocated="";}
		, row=>{row.stock.second.resolved.archiveSha512=r.rows[0].archiveSha512;}
		, row=>{row.stock.first.resolved.requested.Runtime="*";}
		, row=>{row.local.api=r.rows[0].archive;}
		, row=>{row.embedded.review=null;}
	]) {
		const bad=structuredClone(r),row=bad.rows[1];alter(row);
		for(const b of row.builds)b.named=sha256(canonicalJson(row.stock[b.pass]));
		row.comparison=sha256(canonicalJson({schemaVersion: 1,candidate: bad.candidate,verifier: bad.verifier,group: bad.group,route: row.route,profiles: ["dotnet"],inputs: row.inputs,builds: row.builds.map(b=>({...b,facts: row.facts}))}));
		assert.throws(()=>successorNugetNullPositions(bad));
	}
});

test("HostNull requires a single fixed NuGet ID and the same public assembly for compile and runtime",()=>{
	const name="HostNullDemo.Api",id=name+"/1.0.0",lib="lib/net8.0/LeanBridge.HostNullDemo.dll",original=Buffer.alloc(64,11).toString("base64");
	const project={restore: {sources: {"/consumer/feed": {}}},frameworks: {"net8.0": {dependencies: {[name]: {target: "Package",version: "[1.0.0, 1.0.0]"}}}}};
	const assets={version: 3,project,packageFolders: {"/consumer/packages": {}},libraries: {[id]: {path: id.toLowerCase(),sha512: original,type: "package"}},targets: {"net8.0": {[id]: {compile: {[lib]: {}},runtime: {[lib]: {}}}}}};
	const check=a=>nullNugetResolution(a,"/consumer",original);
	assert.deepEqual(check(assets),{requested: {[name]: "[1.0.0, 1.0.0]"},resolved: id,archiveSha512: original,compile: lib,runtime: lib,feed: "prepared-only"});
	for(const mutate of [
		a=>{a.project.restore.sources["https://api.nuget.org/v3/index.json"]={};}
		, a=>{a.project.frameworks["net8.0"].dependencies[name].version="[1.0.0, )";}
		, a=>{a.project.frameworks["net8.0"].dependencies[name].target="Project";}
		, a=>{a.libraries[id].sha512=Buffer.alloc(64).toString("base64");}
		, a=>{a.libraries["LeanBridge.Runtime/1.0.0"]={};}
		, a=>{a.targets["net8.0"][id].runtime={};}
		, a=>{a.targets["net8.0"][id].dependencies={Other: "1.0.0"};}
	]){const bad=structuredClone(assets);mutate(bad);assert.throws(()=>check(bad));}
});

test("NuGet callback and ownership clients require their own package ID and public assembly",()=>{
	const original=Buffer.alloc(64,19).toString("base64");
	const cases=[
		["fin","LeanBridge.Reviewedcallbacks"]
		, ["subtype","LeanBridge.Callbacksubtypes"]
		, ["owned-full","LeanBridge.OwnedCheckedRecords"]
		, ["owned-result-only","LeanBridge.OwnedCheckedRecords.ResultOnly","LeanBridge.OwnedCheckedRecords"]];
	for(const [kind,name,assembly=name] of cases)
	{
		const id=name+"/1.0.0",lib="lib/net8.0/"+assembly+".dll";
		const assets={version: 3,packageFolders: {"/c/packages": {}},project: {restore: {sources: {"/c/feed": {}}},frameworks: {"net8.0": {dependencies: {[name]: {target: "Package",version: "[1.0.0]"}}}}},libraries: {[id]: {type: "package",path: id.toLowerCase(),sha512: original}},targets: {"net8.0": {[id]: {compile: {[lib]: {}},runtime: {[lib]: {}}}}}};
		const check=k=>nullNugetResolution(assets,"/c",original,k);
		assert.equal(check(kind).resolved,id);
		for(const wrong of ["host-null",...cases.map(v=>v[0]).filter(k=>k!==kind),"other","constructor"])assert.throws(()=>check(wrong));
		assets.targets["net8.0"][id].runtime={"lib/net8.0/Consumer.dll": {}};assert.throws(()=>check(kind));
	}
});

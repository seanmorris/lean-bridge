/** @file Verify the selected NuGet release, declared dependency and runtime assets are inseparable. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkNugetAssets} from "../scripts/lib/repaired-nuget-resolution.mjs";
import {repairedNugetLane,systemLanes} from "../scripts/lib/successor-system-corpus.mjs";

test("a green run of another NuGet product cannot supply repaired package evidence",()=>{
	const lane=repairedNugetLane(48966660540,150607863939);
	assert.notEqual(lane.artifactProduct,systemLanes.dotnet.artifactProduct);
	assert.throws(()=>repairedNugetLane(systemLanes.dotnet.run,systemLanes.dotnet.job));
	assert.throws(()=>repairedNugetLane(lane.run,systemLanes.dotnet.job));
});

test("NuGet resolves only the exact component, its managed assembly and shipped native libraries",()=>{
	const name="Lean.Compounds",key=name+"/1.0.0",dll="lib/net8.0/LeanBridge.Compounds.dll";
	const native=["libcompounds.so","libleanshared.so","liblean_bridge_native.so"].map(f=>"runtimes/linux-x64/native/"+f);
	const files=Object.fromEntries([dll,...native].map(f=>[f,{sha256: sha256(f)}]));
	const hash=createHash("sha512").update("original nupkg").digest("base64");
	const row={archive: {sha256: sha256("original nupkg")},facts: {inner: sha256("receipt"),assembly: files[dll].sha256}};
	const assets={
		project: {frameworks: {"net8.0": {dependencies: {[name]: {target: "Package",version: "[1.0.0, 1.0.0]"}}}},restore: {sources: {"/app/feed": {}}}}
		, packageFolders: {"/app/packages": {}}
		, libraries: {[key]: {type: "package",sha512: hash,path: key.toLowerCase(),files: Object.keys(files)}}
		, targets: {"net8.0": {[key]: {type: "package",compile: {[dll]: {}},runtime: {[dll]: {}},runtimeTargets: Object.fromEntries(native.map(f=>[f,{assetType: "native",rid: "linux-x64"}]))}}}
	};
	const check=a=>checkNugetAssets("compounds",row,a,"/app",hash,files);
	assert.deepEqual(check(assets).direct,[key]);
	for(const mutate of [
		a=>{a.project.restore.sources["unrelated-feed"]={};}
		, a=>{a.project.frameworks["net8.0"].dependencies[name].version="[1.0.0, )";}
		, a=>{a.libraries[key].sha512=createHash("sha512").update("substituted nupkg").digest("base64");}
		, a=>{a.targets["net8.0"][key].dependencies={Runtime: "1.0.0"};}
		, a=>{delete a.targets["net8.0"][key].runtimeTargets[native[0]];}
		, a=>{a.libraries[key].files.pop();}
		, a=>{a.packageFolders["/shared/cache"]={};}
	]){const bad=structuredClone(assets);mutate(bad);assert.throws(()=>check(bad));}
});

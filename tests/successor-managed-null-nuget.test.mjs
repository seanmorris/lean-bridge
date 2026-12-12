/** @file A NuGet file copied by hand or an incidental framework dependency is not evidence of a named restore. */
import assert from "node:assert/strict";
import test from "node:test";
import {nullNugetResolution} from "../scripts/lib/successor-managed-null-nuget.mjs";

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

/** @file Restore the single public NuGet coordinate with a stock, isolated offline client. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {nugetFixtures} from "./candidate-nuget-corpus.mjs";

const digest=async(path,algorithm="sha256",encoding="hex")=>{
	const hash=createHash(algorithm);for await(const part of createReadStream(path))hash.update(part);return hash.digest(encoding);
};
/**
 * Retain only stable, observed resolver facts; absolute scratch directories are never release identities.
 *
 * @param fixture - Original corpus suite.
 * @param row - Replayed package handoff and original caller observations.
 * @param assets - NuGet's project.assets.json.
 * @param root - Empty consumer root that contained the sole permitted feed.
 * @param sha512 - Actual hash of the original nupkg, in NuGet's base64 encoding.
 * @param files - Shipped component inventory from inside the installed nupkg.
 */
export function checkNugetAssets(fixture,row,assets,root,sha512,files)
{
	const [,slug]=nugetFixtures[fixture],name="Lean."+slug,key=name+"/1.0.0",dll="lib/net8.0/LeanBridge."+slug+".dll";
	assert.match(sha512,/^[A-Za-z0-9+/]{86}==$/u);
	assert.deepEqual(assets.project.frameworks["net8.0"].dependencies,{[name]: {target: "Package",version: "[1.0.0, 1.0.0]"}});
	assert.deepEqual(assets.project.restore.sources,{[join(root,"feed")]: {}});assert.deepEqual(assets.packageFolders,{[join(root,"packages")]: {}});
	assert.deepEqual(Object.keys(assets.libraries),[key]);const lib=assets.libraries[key];
	assert.deepEqual([lib.sha512,lib.type,lib.path],[sha512,"package",key.toLowerCase()]);
	assert.deepEqual(Object.keys(assets.targets),["net8.0"]);assert.deepEqual(Object.keys(assets.targets["net8.0"]),[key]);
	const bound=assets.targets["net8.0"][key];assert.equal(bound.type,"package");assert.deepEqual(bound.dependencies??{},{});
	for(const k of ["compile","runtime"])assert.deepEqual(Object.keys(bound[k]),[dll]);
	assert.equal(files[dll].sha256,row.facts.assembly);
	const natives=Object.keys(files).filter(f=>f.startsWith("runtimes/")).sort();assert.ok(natives.length>=3);
	for(const f of natives)
	{assert.match(f,/^runtimes\/linux-x64\/native\/lib[a-z0-9_]+\.so$/u);assert.match(files[f].sha256,/^[a-f0-9]{64}$/u);}
	assert.deepEqual(bound.runtimeTargets,Object.fromEntries(natives.map(f=>[f,{assetType: "native",rid: "linux-x64"}])));
	for(const f of [dll,...natives])assert.ok(lib.files.includes(f));
	return {direct: [key],archive: row.archive.sha256,nugetSha512: sha512,assembly: row.facts.assembly,receipt: row.facts.inner,native: Object.fromEntries(natives.map(f=>[f,files[f].sha256]))};
}
/**
 * Feed a fresh SDK application only the original component package. Reopen what NuGet installed.
 *
 * @param fixture - Verified corpus suite selected by the caller.
 * @param row - Archive identities and compiler/runtime facts from both original builds.
 * @param dir - One first-pass, one-route directory in the authenticated upload.
 */
export async function reinstallNugetRelease(fixture,row,dir)
{
	const [,slug]=nugetFixtures[fixture],name="Lean."+slug,filename=name+".1.0.0.nupkg";
	assert.equal(row.archive.path,"archives/"+filename);
	const dotnet=await realpath(process.env.LEAN_BRIDGE_DOTNET),root=await mkdtemp(join(tmpdir(),"lb-reinstall-nuget-"));
	try
	{
		const feed=join(root,"feed"),packages=join(root,"packages"),original=join(dir,"handoff",row.archive.path);
		await mkdir(feed);await copyFile(original,join(feed,filename));assert.equal(await digest(original),row.archive.sha256);
		const sha512=await digest(original,"sha512","base64");
		await writeFile(join(root,"Client.csproj"),'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0</TargetFramework><NuGetAudit>false</NuGetAudit></PropertyGroup><ItemGroup><PackageReference Include="'+name+'" Version="[1.0.0]"/></ItemGroup></Project>');
		await writeFile(join(root,"NuGet.Config"),'<configuration><packageSources><clear/><add key="component" value="feed"/></packageSources><fallbackPackageFolders><clear/></fallbackPackageFolders></configuration>');
		const options={cwd: root,encoding: "utf8",env: {PATH: "/usr/bin:/bin",HOME: root,DOTNET_ROOT: dirname(dotnet),DOTNET_CLI_HOME: root,DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_NOLOGO: "1",DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: "true",NUGET_PACKAGES: packages,LANG: "C"}};
		await writeFile(join(root,"global.json"),JSON.stringify({sdk: {version: "8.0.424",rollForward: "disable"}}));
		assert.equal(execFileSync(dotnet,["--version"],options).trim(),"8.0.424");
		execFileSync(dotnet,["restore","Client.csproj","--configfile","NuGet.Config","--disable-parallel","--no-cache"],options);
		const installed=join(packages,name.toLowerCase(),"1.0.0");
		assert.equal(await digest(join(installed,filename.toLowerCase())),row.archive.sha256);
		assert.equal((await readFile(join(installed,filename.toLowerCase()+".sha512"),"utf8")).trim(),sha512);
		const raw=await readFile(join(installed,"lean-bridge/package-receipt.json"));assert.equal(sha256(raw),row.facts.inner);
		const receipt=JSON.parse(raw);assert.equal(receipt.runtimeIdentity,row.runtime);
		const assets=JSON.parse(await readFile(join(root,"obj/project.assets.json")));
		const resolved=checkNugetAssets(fixture,row,assets,root,sha512,receipt.files);
		assert.equal(await digest(join(installed,"lib/net8.0/LeanBridge."+slug+".dll")),resolved.assembly);
		for(const [f,hash] of Object.entries(resolved.native))assert.equal(await digest(join(installed,f)),hash);
		return resolved;
	}
	finally
	{await rm(root,{recursive: true});}
}

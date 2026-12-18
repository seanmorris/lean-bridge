/** @file Install Workshop.Host and exercise the original CLR record caller without its producing toolchain. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {namedNugetResolution} from "./successor-managed-null-nuget.mjs";
import {clrPacketRuntimeImage} from "./stock-clr-packet-installs.mjs";
import {runIsolatedNugetDeployment} from "./isolated-nuget-deployment.mjs";

/**
 * Use a single, offline NuGet source. Close the package, project graph and deployed bytes before launching.
 *
 * @param options - Verified package row, its original .nupkg, and the exact two C# sources from the product.
 */
export async function reinstallClrHostFields(options)
{
	const {row,file,caller,wrong}=options,scratch=await mkdtemp(join(tmpdir(),"lb-clr-field-stock-"));
	try
	{
		const root=join(scratch,"consumer"),feed=join(root,"feed"),app=join(root,"out");
		await mkdir(feed,{recursive: true});const sdk="8.0.424",version="8.0.30";
		const command=await realpath(process.env.LEAN_BRIDGE_DOTNET);
		const env={
			...process.env,HOME: root,DOTNET_ROOT: dirname(command),DOTNET_CLI_HOME: root
			, NUGET_PACKAGES: join(root,"packages"),DOTNET_PROCESSOR_COUNT: "1"
			, DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_NOLOGO: "1"
			, MSBUILDDISABLENODEREUSE: "1",DOTNET_MULTILEVEL_LOOKUP: "0"
		};
		const invoke=(args,status=0)=>{
			const r=spawnSync(command,args,{cwd: root,env,encoding: "utf8",timeout: 150000});
			if(r.error)throw r.error;assert.equal(r.status,status,r.stdout+r.stderr);return r.stdout+r.stderr;
		};
		const name="Workshop.Host",assembly="LeanBridge.Workshop.dll",archive=name+".1.0.0.nupkg";
		const bytes=await readFile(file);assert.equal(sha256(bytes),row.archive);assert.equal(bytes.length,row.archiveBytes);
		const digest=createHash("sha512").update(bytes).digest("base64");
		await copyFile(file,join(feed,archive));
		const save=(p,data)=>writeFile(join(root,p),data,{flag: "wx"});
		await save("global.json",canonicalJson({sdk: {version: sdk,allowPrerelease: false,rollForward: "disable"}}));
		await save("NuGet.Config","<configuration><packageSources><clear /></packageSources></configuration>");
		await save("Consumer.csproj",'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><Nullable>enable</Nullable><UseAppHost>false</UseAppHost><DebugType>none</DebugType><EnableDefaultCompileItems>false</EnableDefaultCompileItems><TreatWarningsAsErrors>true</TreatWarningsAsErrors><NuGetAudit>false</NuGetAudit></PropertyGroup><ItemGroup><Compile Include="Program.cs"/><Compile Include="WrongMeter.cs"/><PackageReference Include="Workshop.Host" Version="[1.0.0]"/></ItemGroup></Project>');
		await save("Program.cs",caller);await save("WrongMeter.cs",wrong);
		assert.equal(invoke(["--version"]).trim(),sdk);
		invoke(["restore","--source",feed,"--configfile","NuGet.Config","--disable-parallel"]);
		const resolved=namedNugetResolution(JSON.parse(await readFile(join(root,"obj/project.assets.json"))),root,digest,name,assembly);
		const installed=join(root,"packages/workshop.host/1.0.0");
		assert.equal(sha256(await readFile(join(installed,archive.toLowerCase()))),row.archive);
		const inner=await readFile(join(installed,"lean-bridge/package-receipt.json")),receipt=JSON.parse(inner);
		assert.equal(sha256(inner),row.archiveContents.manifest);
		assert.equal(receipt.kind,"lean-bridge-native-dotnet-io");assert.equal(receipt.runtimeIdentity,row.runtime);
		const build=["build","-c","Release","--no-restore","--disable-build-servers","-m:1","-p:UseSharedCompilation=false","-o",app];
		const refusal=invoke([...build,"-p:DefineConstants=WRONG_METER"],1);
		assert.match(refusal,/WrongMeter\.cs.*error CS1503: .*Pair<object>.*Pair<Meter>/u);
		assert.deepEqual([...new Set(Array.from(refusal.matchAll(/: error (\w+):/gu),m=>m[1]))],["CS1503"]);
		invoke(build);
		const outputFiles=await nativeArtifactPaths(app),outputs={};
		assert.deepEqual(outputFiles,[...Object.keys(row.assemblies),...Object.keys(row.native),"Consumer.dll","Consumer.deps.json","Consumer.runtimeconfig.json"].sort());
		for(const path of outputFiles)
		{
			const b=await readFile(join(app,path)),h=sha256(b);outputs[path]={bytes: b.length,sha256: h};
			if(Object.hasOwn(row.native,path))assert.equal(h,row.native[path]);
			if(Object.hasOwn(row.assemblies,path))assert.equal(h,row.assemblies[path]);
		}
		const image=clrPacketRuntimeImage;
		const calls=await runIsolatedNugetDeployment({scratch,root,context: {command,outputs},version,image,expected: row.observed+"\n"});
		return {
			sdk,version,image,resolved,archive: row.archive,caller: sha256(caller)
			, wrong: sha256(wrong),negative: "CS1503",inner: sha256(inner)
			, runtime: row.runtime,outputs,...calls
		};
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
}

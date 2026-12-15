/** @file Install the NuGet file, then run the original and boundary callers using only a relocated .NET runtime. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {access,copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {sdkFreeDotnet} from "./candidate-clr-field-observer.mjs";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
export const clrDialsTree="a0f92cd915fb77d902fa83390c51ec227b55199df6bf0baeb044ef5d2fe36562",clrDialsInputs="eb30cc4b8bfe1e0d3be1104c1ba0dc297b41d8e9bf344322c1fee69185ad3176";
const hashFile=async p=>sha256(await readFile(p)),missing=p=>assert.rejects(access(p),{code: "ENOENT"});
const modeNames={original: ["ordinary","shutdown"],boundary: ["boundary"]};
const expected={ordinary: "7 opens, 11 pulls, 7 closes",shutdown: "",boundary: ["empty:False","units:True,True","Dials.checked:factory","item:0","Dials.checkedNext:step:exhausted=True","recovered:0,1","counts:40904"].join("\n")};
const clients=kind=>kind==="original"?["InstalledCursor.cs","Audit.cs"]:["Boundary.cs"];
const csproj='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks><UseAppHost>false</UseAppHost><NuGetAudit>false</NuGetAudit><DebugType>none</DebugType><Deterministic>true</Deterministic></PropertyGroup><ItemGroup><PackageReference Include="Acme.Dials" Version="[1.0.0]"/></ItemGroup></Project>';
const config="<configuration><packageSources><clear /></packageSources></configuration>";
/**
 * Select the single package for this installed Dials client.
 *
 * @param ps - Verified package records.
 */
export function clrDialsPackage(ps)
{
	assert.equal(ps.length,1);const [p]=ps;assert.deepEqual([p.role,p.ecosystem,p.target,p.profile,p.name,p.version,p.runtimeDelivery,p.requires],["component","nuget","nuget","native-dotnet-io-v1","Acme.Dials","1.0.0","embedded",[]]);
	assert.equal(p.artifacts.length,1);const [a]=p.artifacts;assert.equal(a.path,"archives/Acme.Dials.1.0.0.nupkg");assert.match(a.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);return p;
}
/**
 * Check application output and final state for every caller.
 *
 * @param obs - Captured runs by client.
 * @param inputs - Authenticated caller sources.
 */
export function checkClrDialsObservations(obs,inputs)
{
	assert.deepEqual(Object.keys(obs).sort(),["boundary","original"]);
	for(const [kind,modes] of Object.entries(modeNames))
	{
		const o=obs[kind];assert.deepEqual(Object.keys(o).sort(),["client","deps","runs","sources"]);
		for(const d of [o.client,o.deps])assert.match(d,/^[a-f0-9]{64}$/u);
		assert.deepEqual(o.sources,Object.fromEntries(clients(kind).map(n=>[n,sha256(inputs.clients[n])])));
		assert.deepEqual(o.runs,Object.fromEntries(modes.map(m=>[m,{stdout: expected[m],state: "closed"}])));
	}
	assert.notEqual(obs.original.client,obs.boundary.client);
}
/**
 * Install the original client and exercise its isolated runtime.
 *
 * @param handoff - Release directory.
 * @param packages - Verified package records.
 * @param inputs - Source and installer helpers.
 * @param ir - Binding IR bytes.
 * @param ev - Elaboration evidence.
 * @param options - Repeat each observation after relocation.
 */
export async function installClrDials(handoff,packages,inputs,ir,ev,options={})
{
	const {repeatRelocated=false}=options;
	const p=clrDialsPackage(packages),a=p.artifacts[0],dotnet=await realpath(process.env.LEAN_BRIDGE_DOTNET);
	const {runNativeTool: run}=await inputs.load("tests/helpers/native-effect-consumers.mjs"),dir=await mkdtemp(join(tmpdir(),"clr-dials-"));
	try
	{
		const runtime=join(dir,"runtime"),versions=await sdkFreeDotnet(dotnet,runtime);await missing(join(runtime,"sdk"));
		const host=join(runtime,"dotnet"),source=join(handoff,a.path),pkg64=createHash("sha512").update(await readFile(source)).digest("base64");
		const installRoot=join(dir,"install"),feed=join(installRoot,"feed"),cache=join(installRoot,"packages"),home=join(installRoot,"home");
		await mkdir(installRoot);for(const n of [feed,home])await mkdir(n);await copyFile(source,join(feed,basename(a.path)));
		const env={...process.env,DOTNET_ROOT: dirname(dotnet),NUGET_PACKAGES: cache,DOTNET_CLI_HOME: home,HOME: home,DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_PROCESSOR_COUNT: "1",DOTNET_NOLOGO: "1",DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1",MSBUILDDISABLENODEREUSE: "1"};
		const sdk=await run(dotnet,["--version"],installRoot,env);assert.equal(sdk,"8.0.424");
		const observations={},assembly={},native={};let inner,entry;
		for(const kind of Object.keys(modeNames))
		{
			const app=join(installRoot,kind);await mkdir(app);await writeFile(join(app,"NuGet.Config"),config);await writeFile(join(app,"Client.csproj"),csproj);
			for(const n of clients(kind))await writeFile(join(app,n),inputs.clients[n],{flag: "wx"});
			await run(dotnet,["restore","--source",feed,"--configfile","NuGet.Config","--disable-parallel"],app,env);
			const assets=JSON.parse(await readFile(join(app,"obj/project.assets.json"))),coord=p.name+"/"+p.version;
			assert.deepEqual(Object.keys(assets.libraries),[coord]);const lib=assets.libraries[coord];assert.equal(lib.sha512,pkg64);assert.equal(lib.path,"acme.dials/1.0.0");
			assert.deepEqual(Object.keys(assets.project.restore.sources),[feed]);const installed=join(cache,lib.path);
			assert.equal(await hashFile(join(installed,basename(a.path).toLowerCase())),a.sha256);
			const meta=await readFile(join(installed,"lean-bridge/package-receipt.json")),m=JSON.parse(meta);
			assert.equal(meta.toString(),canonicalJson(m));inner=sha256(meta);entry=m.assembly;
			assert.equal(entry,"LeanBridge.Dials");assert.deepEqual(await readFile(join(installed,"lean-bridge/binding-ir.json")),ir);assert.deepEqual(await readFile(join(installed,"lean-bridge/elaboration.json")),ev);
			for(const [path,f] of Object.entries(m.files))
			{
				if(path.startsWith("lib/net8.0/")&&path.endsWith(".dll"))assembly[basename(path)]=f.sha256;
				else if(path.startsWith("runtimes/linux-x64/native/")&&path.endsWith(".so"))native[path]=f.sha256;
				else continue;
				assert.equal(await hashFile(join(installed,path)),f.sha256);
			}
			assert.ok(Object.hasOwn(assembly,entry+".dll")&&Object.keys(native).length>=3);
			await run(dotnet,["build","--no-restore","--disable-build-servers","-m:1","/p:UseSharedCompilation=false","/p:PathMap="+app+"=/client","-o","dist"],app,env);
			const moved=join(dir,kind);await rename(join(app,"dist"),moved);
			for(const [n,h] of Object.entries({...assembly,...native}))assert.equal(await hashFile(join(moved,n)),h,n);
			const deps=await readFile(join(moved,"Client.deps.json"));assert.deepEqual(Object.keys(JSON.parse(deps).libraries).sort(),[coord,"Client/1.0.0"].sort());
			observations[kind]={sources: Object.fromEntries(clients(kind).map(n=>[n,sha256(inputs.clients[n])])),client: await hashFile(join(moved,"Client.dll")),deps: sha256(deps),runs: {}};
		}
		await rm(installRoot,{recursive: true});await missing(installRoot);assert.deepEqual((await readdir(runtime)).sort(),["dotnet","host","shared"]);
		const relocated={};
		for(const pass of repeatRelocated?["first","moved"]:["first"])for(const [kind,modes] of Object.entries(modeNames))
		{
			const app=join(dir,(pass==="first"?"":"moved-")+kind);
			if(pass==="moved")
			{await rename(join(dir,kind),app);await missing(join(dir,kind));relocated[kind]={};}
			const runs=pass==="first"?observations[kind].runs:relocated[kind];
			for(const m of modes)
			{
				const cwd=join(dir,pass+"-run-"+m);await mkdir(cwd);const isolated={HOME: cwd,PATH: "/no-build-tools",DOTNET_ROOT: runtime,DOTNET_MULTILEVEL_LOOKUP: "0",DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_PROCESSOR_COUNT: "1",LANG: "C.UTF-8",TMPDIR: cwd,LEAN_NUM_THREADS: "1"};
				const stdout=runCleanStockApplication(host,[join(app,"Client.dll"),m],{cwd,env: isolated,timeout: 90000,maxBuffer: 4<<20}).trim();
				runs[m]={stdout,state: await readFile(join(cwd,"state"),"utf8")};
			}
			if(pass==="moved")assert.deepEqual(runs,observations[kind].runs);
		}
		checkClrDialsObservations(observations,inputs);return {sdk,versions,host: await hashFile(host),archive: a.sha256,inner,entry,assembly,native,project: sha256(csproj),observations,...repeatRelocated?{relocated}:{}};
	}
	finally
	{await rm(dir,{recursive: true});}
}

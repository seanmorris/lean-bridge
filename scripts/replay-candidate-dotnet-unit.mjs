/** @file Restore a local-only NuGet feed and run the public Unit callback client on a supported runtime. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,open,readFile,realpath,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {verifyPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {unitCallbackContract,unitRoutes,unitImage} from "./lib/candidate-jvm-unit.mjs";
import {checkDotnetUnitLog} from "./lib/candidate-dotnet-unit.mjs";
import {systemCorpusClaims} from "./lib/successor-system-corpus.mjs";
import {verifiedRepairedNugetCases} from "./lib/repaired-system-receipts.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor";if(successor)args.shift();
const [zipArg,sdkArg,dest,...extra]=args;assert.ok(dest && !extra.length,"Expected original ZIP, stock .NET SDK directory, new receipt");
const zip=await realpath(zipArg),sdk=await realpath(sdkArg),output=resolve(dest);
const root=fileURLToPath(new URL("../",import.meta.url)),dir=join(root,"docs/evidence/candidate-226b7fe8"),fixtures=join(root,"tests/fixtures/candidate-unit-consumers");
const earlier=join(root,"docs/evidence/successor-c601940/nuget-corpus-hosted.json");
const baseBytes=await readFile(repair?join(root,"docs/evidence/package-repair-f3376a0/nuget-corpus-hosted.json"):successor?earlier:join(dir,"nuget-corpus.json")),base=JSON.parse(baseBytes);
if(repair)verifiedRepairedNugetCases(baseBytes,await readFile(earlier));
else if(successor)
{
	assert.equal(sha256(baseBytes),"c9902283928b970b059932f829fdf2d423e07b4e69e77fe193e5b1eca8b879d5");assert.deepEqual(systemCorpusClaims("dotnet",base),base.positions);
}
else
{
	const ledger=JSON.parse(await readFile(join(dir,"ledger.json")));assert.equal(sha256(baseBytes),ledger.nugetCorpus.sha256);assert.equal(base.candidate,corpusCandidate);assert.equal(base.scope,"direct-nuget-corpus");assert.deepEqual(base.failures,[]);
}
const a=successor?{id: base.hosted.id,apiDigest: base.hosted.digest,sha256: base.hosted.digest.slice(7)}:base.hosted.artifact;
assert.equal("sha256:"+await archiveDigest(zip),a.apiDigest);assert.equal("sha256:"+a.sha256,a.apiDigest);
const members=new Set(execFileSync("unzip",["-Z1",zip],{encoding: "utf8"}).trimEnd().split("\n"));
const docker=(args,timeout=90000)=>execFileSync("docker",args,{encoding: "utf8",timeout,maxBuffer: 2<<20}).trimEnd();
const image=docker(["image","inspect",unitImage,"--format","{{.Id}}"]);assert.match(image,/^sha256:[a-f0-9]{64}$/u);
const room=await statfs(tmpdir());assert.ok(room.bavail*room.bsize>900*1024**2,"Select scratch with space for one NuGet restore and deployment");
const scratch=await mkdtemp(join(tmpdir(),"lb-dotnet-unit-")),input=join(scratch,"input"),routes=[],caller={};
try
{
	await mkdir(input);const rt=join(input,"runtime"),fxr="8.0.30",sdkVersion="8.0.424",dotnet=join(sdk,"dotnet");
	for(const d of ["host/fxr","shared/Microsoft.NETCore.App"])
	{await mkdir(join(rt,d),{recursive: true});await cp(join(sdk,d,fxr),join(rt,d,fxr),{recursive: true});}
	await cp(dotnet,join(rt,"dotnet"));await cp(join(fixtures,"run-dotnet.sh"),join(input,"run.sh"));
	for(const p of ["UnitCaller.cs","UnitCaller.csproj","run-dotnet.sh"]) caller[p]=sha256(await readFile(join(fixtures,p)));
	assert.deepEqual(base.results.callables.map(x=>x.path),unitRoutes);
	for(const old of base.results.callables)
	{
		const route=old.path;assert.deepEqual([old.facts.sdk,old.facts.fxr],[sdkVersion,fxr]);
		const work=await mkdtemp(join(scratch,"project-")),handoff=join(work,"handoff"),feed=join(handoff,"archives"),project=join(work,"client"),client=join(input,"client");
		const home=join(work,"home"),cache=join(work,"packages");await mkdir(feed,{recursive: true});await mkdir(project);await mkdir(home);
		const item=old.archive;assert.equal(item.path,"archives/Lean.Callables.1.0.0.nupkg");const pkg=join(handoff,item.path);
		let contract;
		for(const pass of ["first","second"])
		{
			const prefix="callables/"+pass+"/"+route+"/",member=p=>execFileSync("unzip",["-p",zip,prefix+p],{maxBuffer: 10<<20});
			const rc=member("handoff/package-set-receipt.json");assert.equal(sha256(rc),old.receipt);
			const m=member("model.json");assert.equal(sha256(m),old.model);const ir=JSON.parse(m).bindingIr;
			assert.equal(hashBindingIr(ir),old.bindingIr);contract=unitCallbackContract(ir);
			const passReport=execFileSync("unzip",["-p",zip,"callables/"+pass+"/report.json"],{maxBuffer: 4<<20});
			assert.equal(sha256(passReport),base.originals.callables[pass].report);
			const retained=prefix+"handoff/"+item.path;
			if(pass==="first")
			{
				const fd=await open(pkg,"wx");
				try
				{execFileSync("unzip",["-p",zip,retained],{stdio: ["ignore",fd.fd,"pipe"]});}finally
				{await fd.close();}
			}
			else assert.equal(members.has(retained),false,"The original upload deduplicates the identical second nupkg");
			assert.equal(await archiveDigest(pkg),item.sha256);await writeFile(join(handoff,"package-set-receipt.json"),rc);
			await writeFile(join(handoff,"package-set-receipt.json.sha256"),member("handoff/package-set-receipt.json.sha256"));
			await verifyPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		}
		const inner=execFileSync("unzip",["-p",pkg,"lean-bridge/package-receipt.json"]);assert.equal(sha256(inner),old.facts.inner);
		const spec=JSON.parse(inner);assert.deepEqual([spec.glibcMinimumVersion,spec.runtimeIdentity,spec.bindingIrSha256],["2.38",old.runtime,old.bindingIr]);
		const files=Object.fromEntries(Object.entries(spec.files).filter(([p])=>p.startsWith("runtimes/") && p.endsWith(".so")).map(([p,f])=>[p,f.sha256]));
		for(const f of ["UnitCaller.csproj","UnitCaller.cs"]) await cp(join(fixtures,f),join(project,f));
		await writeFile(join(work,"NuGet.Config"),'<configuration><packageSources><clear/><add key="exact" value="handoff/archives"/></packageSources></configuration>');
		const env={HOME: home,PATH: "/unavailable",LC_ALL: "C",DOTNET_CLI_HOME: home,DOTNET_ROOT: sdk,DOTNET_PROCESSOR_COUNT: "1",DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_NOLOGO: "1",DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1",NUGET_PACKAGES: cache,MSBUILDDISABLENODEREUSE: "1",DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: "1"};
		const run=args=>execFileSync(dotnet,args,{cwd: project,env,encoding: "utf8",timeout: 120000});
		assert.equal(run(["--version"]).trim(),sdkVersion);
		run(["restore","UnitCaller.csproj","--disable-parallel","--configfile",join(work,"NuGet.Config"),"-p:NuGetAudit=false"]);
		const assets=JSON.parse(await readFile(join(project,"obj/project.assets.json")));assert.deepEqual(Object.keys(assets.libraries),["Lean.Callables/1.0.0"]);assert.deepEqual(assets.project.restore.sources,{[feed]: {}});
		assert.equal(await archiveDigest(join(cache,"lean.callables/1.0.0/lean.callables.1.0.0.nupkg")),item.sha256);
		let resolution;
		if(repair)
		{
			assert.deepEqual(Object.keys(assets.project.frameworks["net8.0"].dependencies),["Lean.Callables"]);
			const direct=Object.keys(assets.libraries),nugetSha512=assets.libraries[direct[0]].sha512;
			assert.equal(nugetSha512,(await readFile(join(cache,"lean.callables/1.0.0/lean.callables.1.0.0.nupkg.sha512"),"utf8")).trim());
			resolution={direct,nugetSha512};const orig=base.installs.callables[route];
			assert.deepEqual([direct,nugetSha512,item.sha256,old.facts.inner,files],[orig.direct,orig.nugetSha512,orig.archive,orig.receipt,orig.native]);
		}
		// Do not include fresh scratch paths in the downstream assembly's portable debug identity.
		const deterministic=successor?["-p:PathMap="+work+"=/_/unit","-p:DebugType=None","-p:DebugSymbols=false"]:[];
		run(["build","UnitCaller.csproj","--no-restore","--disable-build-servers","-c","Release","-m:1","-p:UseSharedCompilation=false",...deterministic,"-o",client]);
		const assembly=await archiveDigest(join(client,"LeanBridge.Callables.dll"));assert.equal(assembly,old.facts.assembly);
		for(const [file,digest] of Object.entries(files)) assert.equal(await archiveDigest(join(client,file)),digest);
		const compiled=await archiveDigest(join(client,"UnitCaller.dll"));await rm(work,{recursive: true});
		let container;
		try
		{
			const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;
			container=docker(["create","--pull=never","--network=none","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus",cpu]:[],"--memory=512m","--pids-limit=96","--cap-drop=ALL","--security-opt=no-new-privileges","--user","65534:65534",unitImage,"/bin/sh","/input/run.sh"]);assert.match(container,/^[a-f0-9]{64}$/u);
			docker(["cp",input,container+":/input"]);
			const stdout=runCleanStockApplication("docker",["start","-a",container],{timeout: 120000,maxBuffer: 2<<20}).trimEnd();
			assert.equal(docker(["inspect","--format","{{.State.ExitCode}}",container]),"0");
			routes.push({route,archive: item.sha256,receipt: old.receipt,model: old.model,binding: old.bindingIr,runtime: old.runtime,inner: old.facts.inner,assembly,compiled,contract,files,...repair?{resolution}:{},stdout: sha256(stdout),observation: checkDotnetUnitLog(stdout,files)});
		}
		finally
		{if(container && /^[a-f0-9]{64}$/u.test(container)) docker(["rm","-f",container]);await rm(client,{recursive: true});}
	}
	const b=canonicalJson({schemaVersion: 1,candidate: successor?base.product:corpusCandidate,scope: (repair?"repaired":successor?"successor":"installed")+"-dotnet-unit-callback-parameter",parent: sha256(baseBytes),upload: a.id,zip: a.sha256,image,distribution: unitImage,tools: {sdk: sdkVersion,fxr,host: await archiveDigest(dotnet)},caller,routes});
	await writeFile(output,b,{flag: "wx"});console.log("Installed .NET Unit callbacks: "+sha256(b));
}
finally
{await rm(scratch,{recursive: true});}

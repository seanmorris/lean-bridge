/** @file A fresh offline C# application using already qualified NuGet releases, without a Lean compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {constants} from "node:fs";
import {copyFile,link,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRepairedClrWorkerBuilds,repairedClrWorkerReceipt} from "./lib/repaired-clr-worker-builds.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {clrWorkerArchive} from "./lib/candidate-clr-worker-archive.mjs";
import {sdkFreeDotnet} from "./lib/candidate-clr-field-observer.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {clrDonor,clrDeliveryInputs,clrProject,clrDeliverySites,clrDeliveryOutput,clrNugetCacheMembers} from "./lib/candidate-clr-worker-delivery.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const candidate=repair?workshopPackageProduct:corpusCandidate,donorPin=repair?repairedClrWorkerReceipt:clrDonor;
const [arg,dest,...rest]=args;assert.ok(arg&&dest&&!rest.length);
const checkout=await realpath(arg),verifier=dirname(dirname(fileURLToPath(import.meta.url))),hash=v=>sha256(canonicalJson(v));
const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git(checkout,"rev-parse","HEAD"),candidate);assert.equal(git(checkout,"status","--porcelain","--untracked-files=no"),"");
const original=await readFile(join(verifier,"docs/evidence/candidate-226b7fe8/clr-workers.json"));assert.equal(sha256(original),clrDonor);
const raw=repair?await readFile(join(verifier,"docs/evidence/package-repair-f3376a0/clr-worker-builds.json")):original;assert.equal(sha256(raw),donorPin);
const donor=JSON.parse(raw),{paths,sources}=await clrDeliveryInputs(checkout,verifier,donor);assert.equal(donor.candidate,candidate);
if(repair)checkRepairedClrWorkerBuilds(JSON.parse(original),donor.passes);
if(dest==="--preflight")
{console.log("Verified the existing NuGet handoffs and application source identities (no compilation)");process.exit(0);}
const rev=git(verifier,"rev-parse","HEAD");assert.equal(rev,process.env.GITHUB_SHA);
const root=await mkdtemp(join(tmpdir(),"lb-clr-delivery-")),runtime=join(root,"runtime"),sdk=await realpath(process.env.LEAN_BRIDGE_DOTNET);
const run=(exe,args,cwd,env)=>execFileSync(exe,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 8*2**20,stdio: ["ignore","pipe","pipe"]}).trim();
const missing=p=>assert.rejects(lstat(p),{code: "ENOENT"}),json=async p=>JSON.parse(await readFile(p));
const deploymentFiles=async dir=>{const out={};for(const p of await nativeArtifactPaths(dir))out[p]=sha256(await readFile(join(dir,p)));return out;};
const stages=["first","second"],routes=["ordinary","reviewed"],site={},records={},ids={};
try
{
	const tools={version: run(sdk,["--version"],root,process.env),binary: sha256(await readFile(sdk)),versions: await sdkFreeDotnet(sdk,runtime)};assert.equal(tools.version,"8.0.424");
	const host=join(runtime,"dotnet");assert.equal(sha256(await readFile(host)),tools.binary);
	const api=p=>JSON.parse(corpusApi(p)),donorRun=api("runs/"+donor.hosted.run);
	assert.deepEqual([donorRun.head_sha,donorRun.run_attempt,donorRun.conclusion],[donor.verifier,1,"success"]);
	for(const pass of stages)
	{
		const level=join(root,pass);await mkdir(level);const feedInputs={},closures={};
		for(const r of ["ordinary","peer","reviewed"])
		{
			// Repaired uploads retain one archive after proving both independent builds byte-identical.
			// The second install still creates a fresh feed, cache, project, SDK home and deployment.
			const k=(repair?"first":pass)+"-"+r,pin=donor.hosted.uploads[k],meta=api("artifacts/"+pin.upload);
			assert.deepEqual([meta.id,meta.digest,meta.size_in_bytes,meta.workflow_run.id,meta.expired],[pin.upload,pin.digest,pin.bytes,donor.hosted.run,false]);ids[k]=pin;
			await withBoundedCandidateArchive(meta,null,220,async dir=>{
				const p=await clrWorkerArchive(dir,r);assert.deepEqual(p,donor.passes[pass].packs[r]);
				if(r!=="peer")
{const s=clrDeliverySites(await json(join(dir,"binding-ir.json")));if(site[r])assert.deepEqual(site[r],s);site[r]=s;}
				const path=join(level,r+".nupkg");await copyFile(join(dir,p.archive.path),path,constants.COPYFILE_EXCL);feedInputs[r]={path,name: basename(p.archive.path),sha: p.archive.sha256};
			});
		}
		for(const route of routes)
		{
			console.log(pass+"/"+route+": restore the exact original NuGet packages and compile the public callers");
			const scratch=join(level,route);await mkdir(scratch);const project=join(scratch,"consumer"),feed=join(scratch,"feed"),cache=join(scratch,"nuget"),home=join(scratch,"sdk-home");
			for(const p of [project,feed,home])await mkdir(p);
			for(const [n,src] of Object.entries(paths))await copyFile(src,join(project,n));
			await writeFile(join(project,"Client.csproj"),clrProject,{flag: "wx"});
			await writeFile(join(project,"NuGet.Config"),"<configuration><packageSources><clear/></packageSources></configuration>",{flag: "wx"});
			const selected=[route,"peer"];
			for(const r of selected)await link(feedInputs[r].path,join(feed,feedInputs[r].name));
			const env={PATH: "/usr/bin:/bin",LANG: "C.UTF-8",DOTNET_ROOT: dirname(sdk),DOTNET_CLI_HOME: home,HOME: home,NUGET_PACKAGES: cache,DOTNET_NOLOGO: "1",DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_PROCESSOR_COUNT: "1",DOTNET_MULTILEVEL_LOOKUP: "0"};
			run(sdk,["restore","--source",feed,"--configfile","NuGet.Config","--disable-parallel","-m:1","-p:NuGetAudit=false"],project,env);
			const graph=await json(join(project,"obj/project.assets.json")),restored={},expectedFiles={},resolution={};
			assert.deepEqual(Object.keys(graph.libraries).sort(),["Acme.Peer/1.0.0","Acme.Workshop/1.0.0"]);
			if(repair)
			{
				assert.deepEqual(await Promise.all(Object.keys(graph.project.restore.sources).map(p=>realpath(p))),[feed]);
				assert.deepEqual(await Promise.all(Object.keys(graph.packageFolders).map(p=>realpath(p))),[cache]);
				const deps=graph.project.frameworks["net8.0"].dependencies;assert.deepEqual(Object.keys(deps).sort(),["Acme.Peer","Acme.Workshop"]);
				for(const n of Object.keys(deps))assert.deepEqual([deps[n].target,deps[n].version],["Package","[1.0.0, 1.0.0]"]);
			}
			for(const r of selected)
			{
				const n=r==="peer"?"Acme.Peer":"Acme.Workshop",dir=join(cache,n.toLowerCase(),"1.0.0"),original=await readFile(join(dir,feedInputs[r].name.toLowerCase()));
				const digest=sha256(original),sha512=createHash("sha512").update(original).digest("base64");assert.equal(digest,feedInputs[r].sha);assert.equal(graph.libraries[n+"/1.0.0"].sha512,sha512);restored[r]=digest;
				if(repair)resolution[n]={requested: "[1.0.0, 1.0.0]",resolved: n+"/1.0.0",sha512,feed: "prepared-only"};
				const m=await readFile(join(dir,"lean-bridge/package-receipt.json")),pack=donor.passes[pass].packs[r];assert.equal(sha256(m),pack.manifest);
				const inner="lean-bridge/package-receipt.json",cacheZip=feedInputs[r].name.toLowerCase(),members=clrNugetCacheMembers(n,JSON.parse(m).files);
				assert.deepEqual(await nativeArtifactPaths(dir),[...Object.keys(members),inner,cacheZip,cacheZip+".sha512",".nupkg.metadata"].sort());
				assert.equal(await readFile(join(dir,cacheZip+".sha512"),"utf8"),sha512);
				assert.deepEqual(await json(join(dir,".nupkg.metadata")),{version: 2,contentHash: sha512,source: feed});
				for(const [p,rec] of Object.entries(members))
				{
					const bytes=await readFile(join(dir,p));assert.deepEqual({bytes: bytes.length,sha256: sha256(bytes)},rec,p);
					const deployed=p.startsWith("lib/net8.0/")&&p.endsWith(".dll")?basename(p):p.startsWith("runtimes/linux-x64/native/")?p:null;
					if(deployed)
					{if(Object.hasOwn(expectedFiles,deployed))assert.equal(expectedFiles[deployed],rec.sha256);expectedFiles[deployed]=rec.sha256;}
				}
			}
			run(sdk,["build","--no-restore","-c","Release","--disable-build-servers","-m:1","-p:UseSharedCompilation=false","-p:PathMap="+project+"=/_/app"],project,env);
			let app=join(scratch,"installed");await rename(join(project,"bin/Release/net8.0"),app);
			for(const p of [project,feed,cache,home])
			{await rm(p,{recursive: true});await missing(p);}
			const files=await deploymentFiles(app);for(const [f,h] of Object.entries(expectedFiles))assert.equal(files[f],h,f);
			assert.deepEqual(Object.keys(files).filter(p=>p.endsWith(".dll")||p.includes(".so")).sort(),["Client.dll",...Object.keys(expectedFiles)].sort());
			const outputs={};for(const mode of ["installed","relocated"])
			{
				if(mode==="relocated")
				{const old=app;app=join(scratch,"standalone deployment");await rename(old,app);await missing(old);}
				assert.deepEqual(await deploymentFiles(app),files);const cwd=join(scratch,"empty-"+mode);await mkdir(cwd);
				const clean={LANG: "C.UTF-8",PATH: "/no-publisher-tools",DOTNET_ROOT: runtime,DOTNET_MULTILEVEL_LOOKUP: "0",DOTNET_PROCESSOR_COUNT: "1",LEAN_NUM_THREADS: "1",HOME: cwd,TMPDIR: cwd};
				const invoke=args=>runCleanStockApplication(host,args,{cwd,env: clean,timeout: 180000,maxBuffer: 8*2**20}).trim();
				assert.equal(invoke(["--list-sdks"]),"");const o={};
				for(const arg of ["ab","ba","shutdown","delivery"])o[arg]=invoke([join(app,"Client.dll"),arg]).split(/\r?\n/u);
				clrDeliveryOutput(o);outputs[mode]=o;
			}
			const t={restored,expectedFiles,files,outputs,...repair?{resolution}:{}};closures[route]=t;
			console.log(pass+"/"+route+" verified standalone CLR delivery "+hash(t));await rm(scratch,{recursive: true});
		}
		records[pass]=closures;await rm(level,{recursive: true});
	}
	for(const r of routes)
	{const a=records.first[r],b=records.second[r];for(const k of ["restored","expectedFiles","files"])assert.deepEqual(a[k],b[k],r+" "+k);}
	assert.deepEqual(site.ordinary,site.reviewed);
	const report={schemaVersion: 1,candidate,verifier: rev,donor: donorPin,inputs: sources,project: sha256(clrProject),tools,site,ids,records};
	await writeFile(resolve(dest),canonicalJson(report),{flag: "wx"});console.log("Verified installed CLR delivery "+hash(report));
}catch(e)
{if(e.stderr)console.error(e.stderr.toString());if(e.stdout)console.error(e.stdout.toString());throw e;}finally
{await rm(root,{recursive: true});}

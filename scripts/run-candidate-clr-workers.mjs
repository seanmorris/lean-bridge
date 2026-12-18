/** @file Build twice using the frozen CLR publisher and test both released PackageReferences with the unmodified C# client. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRepairedClrWorkerBuilds} from "./lib/repaired-clr-worker-builds.mjs";
import {clrCursorSources,clrCursorPackage} from "./lib/candidate-clr-worker-cursors.mjs";
import {clrDeliverySites} from "./lib/candidate-clr-worker-delivery.mjs";
import {clrWorkerTest,clrWorkerSourceWitness,clrWorkerReview,checkClrWorkerRuns,clrWorkerTapResults} from "./lib/candidate-clr-worker-witness.mjs";
import {clrWorkerArchive} from "./lib/candidate-clr-worker-archive.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const candidate=repair?workshopPackageProduct:corpusCandidate;
const [checkout,dest,...rest]=args;assert.ok(checkout&&dest&&!rest.length);const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",candidate+":"+p),hash=x=>sha256(canonicalJson(x));
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();const inputs=clrWorkerSourceWitness(get,repair);for(const [k,v] of Object.entries(inputs))assert.equal(sha256(await readFile(join(cwd,k))),v);
if(repair)clrCursorSources(f=>get("tests/fixtures/dotnet-host-workers/"+f));
if(dest==="--preflight")
{console.log("Verified frozen CLR worker caller, four public identity positions and original review "+clrWorkerReview);process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const dotnet=process.env.LEAN_BRIDGE_DOTNET;assert.equal(execFileSync(dotnet,["--version"],{encoding: "utf8"}).trim(),"8.0.424");
const out=resolve(dest),routes=["ordinary","peer","reviewed"];assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));
const {retainPackageSetEvidence}=await import(pathToFileURL(join(cwd,"tests/helpers/package-set.mjs")));
const meta=join(out,"control"),passes={};
await mkdir(out);await mkdir(meta);
for(const pass of ["first","second"])
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-clr-workers-")),kept=join(scratch,"releases"),tmp=join(scratch,"tmp"),reports=join(meta,pass);
	try
	{
		await mkdir(kept);await mkdir(tmp);await mkdir(reports);const env={...process.env,TMPDIR: tmp,LEAN_BRIDGE_CACHE: "off",LEAN_BRIDGE_DOTNET_WORKER_HANDOFFS: kept,LEAN_BRIDGE_DOTNET_WORKER_REPLAYS: "1"};
		delete env.LEAN_BRIDGE_CACHE_DIRECTORY;delete env.LEAN_BRIDGE_DOTNET_WORKER_CLI_SOURCE;delete env.NODE_TEST_CONTEXT;
		console.log(pass+": building ordinary, peer and reviewed NuGet packages and restoring both load orders");
		const flags=[];if(repair)
		{env.LEAN_BRIDGE_CLR_CAPTURES=reports;flags.push("--import",new URL("./observe-clr-worker-build.mjs",import.meta.url).href);}
		let tap;try
		{tap=execFileSync(process.execPath,[...flags,"--test","--test-concurrency=1","--test-reporter=tap",clrWorkerTest],{env,cwd,timeout: 62*60_000,maxBuffer: 12<<20});}catch(e)
		{if(e.stdout)await writeFile(join(reports,"run.tap"),e.stdout,{flag: "wx"});console.error(String(e.stdout??"").slice(-8000));throw e;}
		await writeFile(join(reports,"run.tap"),tap,{flag: "wx"});
		const names=await readdir(kept);assert.equal(names.length,1);assert.match(names[0],/^dotnet-worker-releases-[A-Za-z0-9]+$/u);const built=join(kept,names[0]),packs={};
		for(const route of routes)
		{
			const dir=join(built,route),handoff=join(out,pass+"-"+route);await retainPackageSetEvidence(dir,handoff);
			for(const file of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(dir,file),join(handoff,file));
		}
		// Check the preserved copies. A checker failure must not discard the very archive it rejected.
		const captures={},contracts={};
		for(const route of routes)
		{
			packs[route]=await clrWorkerArchive(join(out,pass+"-"+route),route,
				repair&&route!=="peer"?box=>{contracts[route]={delivery: clrDeliverySites(box.api),cursor: clrCursorPackage(box)};}:undefined);
			if(repair)captures[route]=JSON.parse(await readFile(join(reports,route+".json")));
		}
		const lines=clrWorkerTapResults(tap);
		for(const [i,route] of ["ordinary","reviewed"].entries())
		{
			const result=lines[i],a=packs[route],b=packs.peer;assert.deepEqual(result.packages,[route,"peer"].map(r=>({route: r,receipt: packs[r].receipt,archive: packs[r].archive.sha256})));
			checkClrWorkerRuns(result.consumers);for(const k of ["runtime","domain","ledger"])assert.deepEqual(a[k],b[k]);
			for(const k of ["component","dll","receipt"])assert.notEqual(a[k],b[k]);assert.equal(a.publicIr,clrWorkerReview);
		}
		assert.notEqual(packs.ordinary.tree,packs.reviewed.tree);assert.notEqual(packs.ordinary.receipt,packs.reviewed.receipt);
		passes[pass]={packs,results: lines,tap: sha256(tap),...(repair?{captures,contracts}:{})};const bytes=canonicalJson(passes[pass]);await writeFile(join(reports,"trial.json"),bytes,{flag: "wx"});
		console.log(pass+" verified original CLR workers "+sha256(bytes));clean();
	}finally
	{await rm(scratch,{recursive: true});}
}
assert.deepEqual(passes.first.packs,passes.second.packs);assert.notEqual(passes.first.tap,passes.second.tap);
if(repair)checkRepairedClrWorkerBuilds(JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/clr-workers.json",import.meta.url))),passes);
const summary={schemaVersion: 1,candidate,verifier,inputs,review: clrWorkerReview,passes: Object.fromEntries(Object.entries(passes).map(([p,v])=>[p,hash(v)]))};
await writeFile(join(meta,"control.json"),canonicalJson(summary),{flag: "wx"});console.log("Verified both original CLR worker builds "+hash(summary));

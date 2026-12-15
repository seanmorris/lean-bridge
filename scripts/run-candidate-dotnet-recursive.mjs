/** @file Run the candidate’s unchanged recursive NuGet acceptance twice, retaining the handoff before the author is removed. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,mkdtemp,readFile,realpath,rename,rm,symlink,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dotnetRecursiveReports,dotnetRecursiveSites,nugetRecursiveRoutes} from "./lib/candidate-dotnet-recursive.mjs";
import {recursivePortableReview} from "./lib/candidate-portable-recursive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
import {captureRecursiveNugetBuild,checkRecursiveNugetCapture,checkRecursiveNugetInputs,recursiveNugetControl} from "./lib/repaired-nuget-recursive-builds.mjs";

const [checkout,destination,...extra]=process.argv.slice(2),repair=extra[0]==="--repair",candidate=repair?workshopPackageProduct:corpusCandidate;
assert.ok(checkout&&destination);assert.deepEqual(extra,repair?["--repair"]:[]);
const cwd=await realpath(checkout),out=resolve(destination),preflight=destination==="--preflight",git=(...a)=>execFileSync("git",a,{cwd});
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const scratch=await mkdtemp(join(tmpdir(),"lb-candidate-recursive-clr-")),entry="tests/helpers/dotnet-recursive-callable-acceptance.mjs",inputs={};
const get=p=>{const b=git("show",candidate+":"+p);inputs[p]=sha256(b);return b;};
const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers/"+n+".mjs")));
const original=get(entry),source=original.toString(),files=[...source.matchAll(/from '(.+?)';/gu)].map(m=>m[1]);
assert.equal(files.filter(p=>p==="./package-set.mjs").length,1);
/**
 * Stage the recursive .NET client and its retained inputs.
 *
 * @param root - Root of the isolated build or deployment.
 * @param records - Build records for the independent runs.
 */
async function stage(root,records)
{
	const folder=join(root,"tests/helpers");await mkdir(folder,{recursive: true});await symlink(join(cwd,"src"),join(root,"src"),"dir");
	const filename=join(root,entry);await copyFile(join(cwd,entry),filename);assert.deepEqual(await readFile(filename),original);
	for(const p of new Set(files.filter(n=>n.startsWith("./")&&n!=="./package-set.mjs")))
	{
		assert.match(p,/^\.\/[\w-]+\.mjs$/u);const f="tests/helpers/"+p.slice(2);assert.deepEqual(await readFile(join(cwd,f)),get(f));
		await symlink(join(cwd,f),join(folder,p.slice(2)));
	}
	const set=JSON.stringify(pathToFileURL(join(cwd,"tests/helpers/package-set.mjs")).href);
	await writeFile(join(folder,"package-set.mjs"),[
		"import {copyPackageSetHandoff as original,retainPackageSetEvidence} from "+set+";"
		, "import {observeJvmHandoff as retain} from "+JSON.stringify(new URL("./lib/candidate-handoff-observer.mjs",import.meta.url).href)+";"
		, "export async function copyPackageSetHandoff(source,target){const r=await original(source,target);await retain(source,target,"+JSON.stringify(records)+",retainPackageSetEvidence);return r;}"
	].join("\n"),{flag: "wx"});return (await import(pathToFileURL(filename))).checkDotnetRecursiveCallables;
}
const docPaths=["docs/publish/nuget.md","docs/consume/dotnet.md"];
const old=repair?await recursiveNugetControl():null,roots=new Set();
/**
 * Execute a staged recursive .NET trial for one isolated pass.
 *
 * @param root - Root directory for this isolated replay.
 * @param records - Build records for the independent runs.
 * @param work - Isolated execution directory.
 * @param pass - First or second isolated build.
 */
async function runStaged(root,records,work,pass)
{
	const captures=new Map(),dispose=repair?observeOracleBuilds(root,async(...args)=>{
		const c=await captureRecursiveNugetBuild(...args);assert.ok(!captures.has(c.route));captures.set(c.route,c);
	},true,"dotnet-recursive-callable-acceptance.mjs"):()=>{};
	try
	{
		const check=await stage(root,records);assert.equal(typeof check,"function");if(repair)checkRecursiveNugetInputs(inputs);
		if(!work)return;
		console.log(pass+": run both original hosted recursive NuGet authors");const report=await check(work,s=>console.log(pass+" "+s));
		if(repair)assert.deepEqual([...captures.keys()],nugetRecursiveRoutes);return {report,captures};
	}finally
	{dispose();}
}
try
{
	const inputRoot=join(scratch,"inputs");await mkdir(inputRoot);await symlink(join(cwd,"tests"),join(inputRoot,"tests"),"dir");
	for(const p of docPaths)
	{const f=join(inputRoot,p);await mkdir(dirname(f),{recursive: true});await writeFile(f,get(p),{flag: "wx"});}
	process.chdir(inputRoot);
	const docs=await (await helper("dotnet-recursive-callable-docs")).dotnetRecursiveCallableDocumentation();
	const ir=(await helper("native-recursive-callable-fixture")).nativeRecursiveCallableReviewedIr();assert.equal(hash(ir),recursivePortableReview);
	const sites=dotnetRecursiveSites(ir,get);for(const filename of ["fixtures/onboarding/structured-callables/Structured.lean","fixtures/structured-callable-consumers/wit-aliases.lean","helpers/dotnet-recursive-callable-consumer.mjs","helpers/dotnet-recursive-callable-types.mjs","helpers/dotnet-recursive-callable-faults.mjs","helpers/package-set.mjs"])get("tests/"+filename);
	if(preflight)
	{
		await runStaged(join(scratch,"stage"),join(scratch,"unused"));
		console.log("Pinned NuGet documentation, recursive IR, distinct alias control and byte-identical acceptance module:",hash(inputs));
	}else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);process.chdir(cwd);await mkdir(out);
		for(const p of docPaths)assert.deepEqual(await readFile(join(cwd,p)),get(p));
		const baseline={},trials={},tool=await realpath(process.env.LEAN_BRIDGE_DOTNET);const tools={dotnet: sha256(await readFile(tool)),sdk: execFileSync(tool,["--version"],{encoding: "utf8"}).trim()};
		assert.equal(tools.sdk,"8.0.424");for(const r of nugetRecursiveRoutes)
		{await mkdir(join(out,r));trials[r]=[];}
		for(const pass of ["first","second"])
		{
			const records=join(scratch,pass+"-records");await mkdir(records);
			const {report,captures}=await runStaged(join(scratch,pass+"-module"),records,join(scratch,pass+"-work"),pass);
			assert.deepEqual(report.reports.map(r=>r.path),nugetRecursiveRoutes);
			for(const r of report.reports)
			{
				const route=r.path,dir=join(records,route),handoff=join(dir,"handoff"),mb=await readFile(join(dir,"model.json")),model=JSON.parse(mb);
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(receipt.packages.length,1);
				assert.deepEqual(dotnetRecursiveSites(model.bindingIr,get),sites);const facts=dotnetRecursiveReports(r,route,{pkg: receipt.packages[0],model,receipt: result.receiptSha256,sites,docs});
				assert.equal(facts.model,sha256(mb));assert.equal(receipt.source.treeSha256,facts.tree);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
				const capture=captures.get(route);if(repair)
				{
					checkRecursiveNugetCapture(capture,route,facts,receipt.profiles[0].runtimeIdentity,old.routes.find(o=>o.route===route),roots);
					console.log(route+"/"+pass+" recursive NuGet compiler "+hash(capture));
				}
				const row={route,pass,report: hash(r),facts,...repair?{capture}:{}};await save(join(dir,"report.json"),r);await save(join(dir,"trial.json"),row);trials[route].push(hash(row));
				if(pass==="first")baseline[route]=facts;
				else
				{
					assert.deepEqual(facts,baseline[route]);
					const artifact=r.archive.path,first=join(out,route,"first/handoff",artifact),second=join(handoff,artifact);
					assert.deepEqual(await readFile(first),await readFile(second));await unlink(second);
				}
				// GitHub workspace and runner temp may be separate mounts. Check the copied tree before dropping its scratch duplicate.
				const dest=join(out,route,pass);
				await rename(dir,dest).catch(async e=>{if(e.code!=="EXDEV")throw e;await cp(dir,dest,{recursive: true,force: false,errorOnExist: true});
					assert.deepEqual(await readFile(join(dest,"trial.json")),await readFile(join(dir,"trial.json")));await readVerifiedPackageSetReceipt({receiptPath: join(dest,"handoff/package-set-receipt.json"),artifactRoot: join(out,route,"first/handoff")});await rm(dir,{recursive: true});});
				console.log(route+"/"+pass+" recursive NuGet trial "+hash(row));
			}guard();
		}
		if(repair)assert.equal(roots.size,8);
		for(const route of nugetRecursiveRoutes)
		{const c={candidate,verifier,route,inputs,tools,trials: trials[route],facts: baseline[route]};await save(join(out,route,"comparison.json"),c);console.log(route+" recursive NuGet comparison "+hash(c));}
	}
}finally
{process.chdir(cwd);await rm(scratch,{recursive: true});}

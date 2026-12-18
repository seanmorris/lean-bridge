/** @file Replay each original NuGet upload against two independently reconstructed Lean authors and the C# installed assembly. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {dotnetRecursiveReports,dotnetRecursiveSites,nugetRecursiveRoutes as routes} from "./lib/candidate-dotnet-recursive.mjs";
import {checkRecursiveNugetEvents,checkRecursiveNugetNegatives,checkRecursiveNugetOrigin,recursiveNugetInputDigest,recursiveNugetOrigin,repairedRecursiveNugetOrigin,recursiveNugetUpload} from "./lib/candidate-dotnet-recursive-replay.mjs";
import {inspectRecursiveNugetPackage} from "./lib/candidate-managed-specialization-replay.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRecursiveNugetCapture,checkRecursiveNugetInputs,recursiveNugetControl} from "./lib/repaired-nuget-recursive-builds.mjs";
import {installRecursiveNuget} from "./lib/repaired-nuget-recursive-install.mjs";
import {recursivePortableReview} from "./lib/candidate-portable-recursive.mjs";

const [checkout,dest,...other]=process.argv.slice(2),repair=other[0]==="--repair",control=other[0]==="--control";assert.ok(checkout&&dest);assert.deepEqual(other,repair?["--repair"]:control?["--control"]:[]);
const origin=repair?repairedRecursiveNugetOrigin:recursiveNugetOrigin,candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),out=resolve(dest),git=(...a)=>execFileSync("git",a,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const blob=p=>git("show",candidate+":"+p),load=p=>import(pathToFileURL(join(cwd,p))),fixture="tests/fixtures/onboarding/structured-callables/";
const hash=v=>sha256(canonicalJson(v)),json=b=>{const v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {dotnetRecursiveCallableDocumentation}=await load("tests/helpers/dotnet-recursive-callable-docs.mjs");
const {nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities,nativeRecursiveCallableReviewedIr}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const reviewed=nativeRecursiveCallableReviewedIr(),sites=dotnetRecursiveSites(reviewed,blob);assert.equal(hash(reviewed),recursivePortableReview);
const rejections=blob("tests/helpers/dotnet-recursive-callable-types.mjs").toString();
const authors={},dir=await mkdtemp(join(tmpdir(),"nuget-recursive-inputs-")),previous=process.cwd();let docs;
try
{
	await symlink(join(cwd,"tests"),join(dir,"tests"),"dir");
	for(const p of ["docs/publish/nuget.md","docs/consume/dotnet.md"])
	{await mkdir(dirname(join(dir,p)),{recursive: true});await writeFile(join(dir,p),blob(p),{flag: "wx"});}
	process.chdir(dir);docs=await dotnetRecursiveCallableDocumentation();
	for(const route of routes)
	{
		const root=join(dir,route),review=route==="reviewed-ir";await mkdir(root);
		const config={schemaVersion: 1,modules: ["Structured"],targets: {nuget: {name: "Lean.Structured",version: "1.0.0"}},...review?{}:{exports,arities}};
		for(const f of ["lean-toolchain","lakefile.toml","package.json"])await writeFile(join(root,f),blob(fixture+f),{flag: "wx"});
		await writeFile(join(root,"Structured.lean"),docs.source,{flag: "wx"});
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		if(review)await writeFile(join(root,"structured.binding-ir.json"),canonicalJson(reviewed),{flag: "wx"});
		authors[route]={config,tree: (await inspectLeanProject(root)).sourceTreeSha256};
	}
}finally
{process.chdir(previous);await rm(dir,{recursive: true});}
assert.notEqual(authors[routes[0]].tree,authors[routes[1]].tree);
if(dest==="--preflight")
{console.log(JSON.stringify(Object.fromEntries(routes.map(k=>[k,authors[k].tree]))));process.exit(0);}

const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+origin.run),job=singleAttemptJob(api,run);assert.equal(job.id,origin.job);
const listing=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(listing.total_count,2);assert.deepEqual(listing.artifacts.map(a=>a.name).sort(),routes.map(r=>recursiveNugetUpload(r,repair)).sort());
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
const verified=[],installs=[],roots=new Set(),old=await recursiveNugetControl();let toolchain;
for(const route of routes)
{
	const listed=listing.artifacts.find(a=>a.name===recursiveNugetUpload(route,repair)),id=listed.id,a=api("artifacts/"+id);assert.equal(a.id,id);
	if(repair)
	{
		assert.equal(job.runner_group_name,"GitHub Actions");assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
		for(const k of ["name","size_in_bytes","digest","workflow_run"])assert.deepEqual(a[k],listed[k]);
	}
	checkRecursiveNugetOrigin(route,run,job,a,events,repair);
	const result=await withBoundedCandidateArchive(a,null,128,async root=>{
		const read=p=>readFile(join(root,p)),c=json(await read("comparison.json")),trials=[],pinned=authors[route],review=route==="reviewed-ir";
		assert.deepEqual([c.candidate,c.verifier,c.route],[candidate,origin.verifier,route]);
		if(repair)checkRecursiveNugetInputs(c.inputs);else assert.equal(hash(c.inputs),recursiveNugetInputDigest);
		for(const [p,h] of Object.entries(c.inputs))assert.equal(sha256(blob(p)),h,p);
		const expected=["comparison.json"],builds=[];let pkgFacts;
		for(const pass of ["first","second"])
{
			const start=pass+"/",data=await read(start+"model.json"),model=json(data),base=join(root,pass),first=join(root,"first/handoff");
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(base,"handoff/package-set-receipt.json"),artifactRoot: first});
			const archive="archives/Lean.Structured.1.0.0.nupkg";assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;assert.deepEqual(pkg.artifacts.map(f=>f.path),[archive]);
			assert.equal(receipt.source.treeSha256,pinned.tree);assert.equal(model.sourceIdentity.sourceTreeSha256,pinned.tree);
			assert.deepEqual(model.sourceIdentity.modules.filter(m=>m.module==="Structured").map(m=>m.source.sha256),[sha256(docs.source)]);
			assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,review?canonicalJson(reviewed):null);
			assert.deepEqual(json(await read(start+"lean-bridge.exports.json")),pinned.config);
			if(review)assert.deepEqual(json(await read(start+"structured.binding-ir.json")),reviewed);
			assert.equal(hashBindingIr(model.bindingIr),model.bindingIrSha256);assert.deepEqual(dotnetRecursiveSites(model.bindingIr,blob),sites);
			if(pass==="first")pkgFacts=await inspectRecursiveNugetPackage(base,receipt,{binding: model.bindingIrSha256},data);
			const report=json(await read(start+"report.json")),facts=dotnetRecursiveReports(report,route,{pkg,model,receipt: result.receiptSha256,sites,docs});
			assert.deepEqual([facts.archive,facts.inner,facts.assembly,pkg.runtimeIdentity],[pkgFacts.archive,pkgFacts.manifest,pkgFacts.api["lib/net8.0/LeanBridge.Structured.dll"],pkgFacts.runtime]);
			checkRecursiveNugetNegatives(rejections,report.probes.recursiveTypes,facts.assembly);
			assert.deepEqual(facts,c.facts);const trial=json(await read(start+"trial.json"));assert.deepEqual(trial,{route,pass,report: hash(report),facts,...repair?{capture: trial.capture}:{}});
			if(repair)
{
				checkRecursiveNugetCapture(trial.capture,route,facts,pkg.runtimeIdentity,old.routes.find(r=>r.route===route),roots);
				assert.deepEqual(events.filter(s=>s.startsWith(route+"/"+pass+" recursive NuGet compiler ")),[route+"/"+pass+" recursive NuGet compiler "+hash(trial.capture)]);
				builds.push({pass,report: trial.report,capture: trial.capture});
}
			if((control||repair)&&pass==="first")
{
				installs.push({route,run: await installRecursiveNuget(join(first,archive),report,facts,blob)});console.log("Independently installed recursive NuGet "+route);
}
			trials.push(hash(trial));expected.push(...["model.json","lean-bridge.exports.json","report.json","trial.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...review?["structured.binding-ir.json"]:[],...pass==="first"?["handoff/"+archive]:[]].map(p=>start+p));
}
		assert.deepEqual(await nativeArtifactPaths(root),expected.sort());assert.deepEqual(c.trials,trials);checkRecursiveNugetEvents(route,events,trials,hash(c),c.tools);
		if(toolchain)assert.deepEqual(c.tools,toolchain);else toolchain=c.tools;
		return {route,tree: pinned.tree,comparison: hash(c),trials,facts: c.facts,package: pkgFacts,upload: id,bytes: a.size_in_bytes,digest: a.digest,...repair?{inputs: c.inputs,builds}:{}};
	});
	verified.push(result);
}
const [ordinary,review]=verified;for(const k of ["tree","comparison","upload","digest"])assert.notEqual(ordinary[k],review[k]);
for(const k of ["model","receipt","archive","binding"])assert.notEqual(ordinary.facts[k],review.facts[k]);assert.equal(ordinary.package.runtime,review.package.runtime);clean();
const base={schemaVersion: 1,scope: "installed-nuget-recursive-and-nested-alias",candidate,...origin,attempt: 1,log: sha256(log),inputs: repair?hash(ordinary.inputs):recursiveNugetInputDigest,tools: toolchain,routes: verified};
if(control)assert.deepEqual(base,old);
if(control||repair)assert.deepEqual(installs.map(x=>x.route),routes);
if(repair)
{assert.equal(roots.size,8);assert.deepEqual(ordinary.inputs,review.inputs);}
const bytes=canonicalJson(control||repair?{...base,scope: (repair?"repaired-installed":"historical-installer-control")+"-nuget-recursive",...repair?{conclusion: job.conclusion}:{},installs}:base);
await writeFile(out,bytes,{flag: "wx"});console.log("Verified original recursive NuGet uploads: "+sha256(bytes));

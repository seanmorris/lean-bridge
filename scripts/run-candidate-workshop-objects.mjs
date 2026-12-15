/** @file Build the threaded host-object fixture from two fixed author inputs and run the five original clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runFiveBrowserEngines} from "./lib/candidate-five-browser.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkWorkshopObjectsBrowser,prepareWorkshopObjects,workshopFiles,workshopObjectContract,workshopReview} from "./lib/candidate-workshop-objects.mjs";

const args=process.argv.slice(2),successor=args[0]==="--successor",product=successor?workshopPackageProduct:corpusCandidate;
const [candidate,dest,...extra]=successor?args.slice(1):args;assert.ok(candidate && dest && !extra.length);
const fixture="tests/fixtures/javascript-threaded-host-callbacks",cwd=await realpath(candidate),git=(...xs)=>execFileSync("git",xs,{cwd});
assert.equal(await realpath(process.cwd()),cwd);const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),req=createRequire(join(cwd,"package.json"));
const {installedTaskHarness}=await load("tests/helpers/javascript-wasm-task-cli-harness.mjs");
const {prepareThreadedHostProject}=await load("tests/helpers/javascript-threaded-host-source.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {withInstalledThreadedWorkshop,deployThreadedWorkshop}=await load("tests/helpers/javascript-threaded-delivery-clients.mjs");
const {startSiteServer}=await load("site/serve.mjs"),pw=req("playwright");
const sources={},trees={ordinary: "ca34b6232617025c0fdcdf33a71094d1948cfb7339394d7e1baaae52d74d518f",reviewed: "1121d33d05b0cc68d80a3bd867e672ba993813bd5b6c108ad55b2938cc366fdb"};
for(const n of Object.values(workshopFiles))
{const p=fixture+"/"+n,b=git("show",product+":"+p);assert.deepEqual(await readFile(p),b);sources[n]=sha256(b);}
const tools={node: process.version,typescript: req("typescript/package.json").version,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js"))),playwright: req("playwright/package.json").version};
const prepare=async(p,r)=>{await prepareWorkshopObjects(p,r,prepareThreadedHostProject);assert.equal((await inspectLeanProject(p)).sourceTreeSha256,trees[r]);};
const routes=["ordinary","reviewed"];if(dest==="--preflight")
{
	const root=await mkdtemp(join(tmpdir(),"lb-objects-preflight-"));
	try
	{for(const route of routes) await prepare(join(root,route),route);}
	finally
	{await rm(root,{recursive: true});}
	console.log("Both Workshop author trees, original installed callers and candidate imports verified");process.exit(0);
}
const output=resolve(dest);await mkdir(output);const rows={};
const save=(dir,file,data)=>writeFile(join(dir,file),canonicalJson(data),{flag: "wx"});
for(const route of routes)
{
	const dir=join(output,route);await mkdir(dir);const passes=[];
	for(const pass of ["first","second"])
	{
		const record=join(dir,pass);await mkdir(record);const cleanup=[];
		let author,archive;
		try
		{
			const harness=await installedTaskHarness({after: fn=>cleanup.push(fn)},join(cwd,fixture));author=harness.root;
			const project=join(author,"workshop");await prepare(project,route);await cp(project,join(record,"author"),{recursive: true});
			const built=await harness.release(project,route);assert.equal(built.manifest.source.treeSha256,trees[route]);
			const contract=workshopObjectContract(built.ir),handoff=join(record,"handoff");
			const retained=await retainPackageSetEvidence(join(built.out,"packages/npm"),handoff);
			if(route==="reviewed") assert.equal(sha256(await built.extract("review.binding-ir.json")),workshopReview);
			await copyFile(join(built.out,"javascript-wasm-task-release.json"),join(record,"release.json"));
			archive={contract,source: trees[route],receipt: retained.receiptSha256,component: built.manifest.componentIdentity,runtime: built.manifest.runtimeIdentity,sdk: built.manifest.taskInputsSha256};
		}
		finally
		{for(const fn of cleanup.reverse()) await fn();}
		await assert.rejects(stat(author),{code: "ENOENT"});
		const consumers=await withInstalledThreadedWorkshop(join(record,"handoff"),route,async({app,site,env,copy,metadata,frameworkVersions})=>{
			assert.equal(copy.receiptSha256,archive.receipt);assert.equal(metadata.sourceTreeSha256,archive.source);
			const raw=await readFile(join(app,"node_modules/@lean-bridge/workshop-host-example/metadata/binding-ir.json"));
			assert.deepEqual(workshopObjectContract(JSON.parse(raw)),archive.contract);
			for(const [to,n] of Object.entries(workshopFiles)) await copyFile(join(cwd,fixture,n),join(app,to));
			const run=(...args)=>execFileSync(process.execPath,args,{cwd: app,env,encoding: "utf8",timeout: 90000});
			const node=JSON.parse(run("object-node.mjs"));await save(app,"tsconfig.json",{files: ["typed.mts"],compilerOptions: {strict: true,types: [],module: "NodeNext",target: "ES2022",lib: ["ES2024","DOM"]}});
			run(req.resolve("typescript/bin/tsc"),"-p","tsconfig.json");const emitted=sha256(await readFile(join(app,"typed.mjs"))),typescript=JSON.parse(run("typed.mjs"));
			await writeFile(join(app,"index.html"),'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><div id="component"></div><script>globalThis.recordReady=Promise.withResolvers()</script><script type="module">import("./object-react.mjs").then(m=>recordReady.resolve(m.exercisePage),recordReady.reject)</script>',{flag: "wx"});
			const deployed=await deployThreadedWorkshop(app,site);await assert.rejects(stat(app),{code: "ENOENT"});
			const engines=await runFiveBrowserEngines(site,pw,startSiteServer,checkWorkshopObjectsBrowser,true);
			assert.deepEqual(node,engines.chromium.observations.page);assert.deepEqual(typescript,node);
			return {node,typescript,browser: engines.chromium.observations,engines,frameworkVersions,deployed,emitted,publicIr: sha256(raw),reviewed: metadata.reviewedSourceSha256,source: archive.source,receiptSha256: archive.receipt,sources,typescriptVersion: tools.typescript};
		});
		const facts={archive,consumers};assert.equal(consumers.reviewed,route==="reviewed"?workshopReview:null);await save(record,"observations.json",facts);
		console.log(route,pass,"installed original object clients",sha256(canonicalJson(facts)));passes.push(facts);
	}
	assert.deepEqual(passes[0],passes[1]);rows[route]=passes[0];clean();
}
assert.notEqual(rows.ordinary.archive.receipt,rows.reviewed.archive.receipt);assert.equal(rows.ordinary.archive.runtime,rows.reviewed.archive.runtime);
const comparison=canonicalJson({candidate: product,verifier,tools,rows});await writeFile(join(output,"comparison.json"),comparison,{flag: "wx"});
console.log("npm-workshop-objects checked: "+sha256(comparison));

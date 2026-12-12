/** @file Build the original Tariff twice per route; run its installed clients after removing each publisher. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkExchangeInputs,exchangeTarget} from "./lib/repaired-npm-exchange-inputs.mjs";
import {inspectLeanProject} from "../src/analyze/lean-project.mjs";
import {checkTariffBrowser,checkTariffReport,tariffContract,tariffFiles} from "./lib/candidate-tariff.mjs";
import {runFiveBrowserEngines} from "./lib/candidate-five-browser.mjs";
import {applicationContract,applicationFiles,checkApplicationBrowser,checkApplicationReport} from "./lib/candidate-application-callback.mjs";

const {args,candidate,repair}=exchangeTarget(process.argv.slice(2));
const [checkout,dest,mode,...extra]=args;assert.ok(checkout && dest && !extra.length && (mode===undefined || mode==="application-callbacks"));
const app=mode==="application-callbacks",options={hostFunctions: app},suite=app?"npm-application-callbacks":"npm-tariff";
const manifest=app?applicationFiles:tariffFiles,inspect=app?applicationContract:tariffContract;
const check=app?checkApplicationReport:checkTariffReport,browser=app?checkApplicationBrowser:checkTariffBrowser;
const cwd=await realpath(checkout),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
assert.equal(await realpath(process.cwd()),cwd);
const load=p=>import(pathToFileURL(join(cwd,p)).href);
const git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const req=createRequire(join(cwd,"package.json")),pw=req("playwright");
const {prepareStagedQuoteProject,checkStagedQuoteIdentities}=await load("tests/helpers/staged-quote-project.mjs");
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {runFiveInstalledNpm}=await load("tests/helpers/npm-five-installed.mjs");
const {ledgerFrameworkArchives}=await load("tests/helpers/javascript-ledger-delivery.mjs");
const {startSiteServer}=await load("site/serve.mjs");
const files={},sources={};
for(const [name,rel] of Object.entries(manifest))
{
	const path="tests/fixtures/"+rel,bytes=git("show",candidate+":"+path);files[name]=join(cwd,path);
	assert.deepEqual(await readFile(files[name]),bytes);sources[name]=sha256(bytes);
}
const toolchain={node: process.version,typescript: req("typescript/package.json").version,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js"))),playwright: req("playwright/package.json").version};
assert.match(toolchain.node,/^v22\.\d+\.\d+$/u);
if(dest==="--preflight")
{
	// Exercise both authoring mechanisms and the actual imports without running a compiler.
	const root=await mkdtemp(join(tmpdir(),"lb-tariff-preflight-"));
	try
	{
		for(const route of ["ordinary","reviewed"]) await prepareStagedQuoteProject(join(root,route),route,"npm",options);
		inspect(JSON.parse(await readFile(join(root,"reviewed","api.binding-ir.json"))));
		if(repair)
		{
			const trees=[];for(const route of ["ordinary","reviewed"])trees.push((await inspectLeanProject(join(root,route))).sourceTreeSha256);
			checkExchangeInputs(app?"application-callbacks":"tariff",{trees,sources,inputs: null});
		}
	}
	finally
	{await rm(root,{recursive: true});}
	console.log(suite+" candidate source, both author routes and downstream helper imports verified");process.exit(0);
}
const out=resolve(dest);await mkdir(out);const rows={};
const absent=p=>assert.rejects(stat(p),{code: "ENOENT"});
const save=(dir,name,item)=>writeFile(join(dir,name),canonicalJson(item),{flag: "wx"});
const environment={...process.env,LEAN_BRIDGE_BUILD_BACKEND: "auto",LEAN_BRIDGE_RUNTIME_ROOT: join(cwd,"build/lean-link-spike/lazy")};
for(const route of ["ordinary","reviewed"])
{
	const routeDir=join(out,route);await mkdir(routeDir);const passes=[];
	for(const pass of ["first","second"])
	{
		const dir=join(routeDir,pass);await mkdir(dir);
		const publisher=await mkdtemp(join(tmpdir(),"lb-tariff-author-")),project=join(publisher,"project"),release=join(publisher,"release");
		let original;
		try
		{
			console.log(route,pass,"build");await prepareStagedQuoteProject(project,route,"npm",options);await cp(project,join(dir,"source"),{recursive: true});
			await buildCanonicalProject({projectRoot: project,outputRoot: release,engineRoot: cwd,environment,cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			original=await retainPackageSetEvidence(join(release,"packages/npm"),join(dir,"handoff"));
			await cp(join(release,"javascript-wasm-release.json"),join(dir,"release.json"));
		}
		finally
		{await rm(publisher,{recursive: true});}
		await absent(publisher);
		const work=await mkdtemp(join(tmpdir(),"lb-tariff-consumer-"));
		try
		{
			console.log(route,pass,"relocated JS, emitted TS, Chromium, Firefox and WebKit");let contract;
			const verify=(model,ir,profile,r)=>{contract=inspect(ir);return checkStagedQuoteIdentities(model,ir,profile,r,options);};
			const frameworks=await ledgerFrameworkArchives(work);
			const report=await runFiveInstalledNpm({work,set: join(dir,"handoff"),route,name: "@example/tariff-quotes",files,frameworks,verify});
			check(report,sources);assert.equal(report.receiptSha256,original.receiptSha256);assert.equal(report.route,route);
			assert.deepEqual(report.archives,original.receipt.packages.map(p=>p.artifacts[0]));
			await absent(join(work,route+"-app"));await absent(join(work,route+"-handoff"));
			const engines=await runFiveBrowserEngines(join(work,route+"-site"),pw,startSiteServer,browser);
			const facts={report,contract,engines};await save(dir,"consumers.json",facts);passes.push(facts);
		}
		finally
		{await rm(work,{recursive: true});}
	}
	assert.deepEqual(passes[1],passes[0],"Relocated packages or public executions differ");rows[route]=passes[0];
}
assert.notEqual(rows.ordinary.report.receiptSha256,rows.reviewed.report.receiptSha256);
assert.equal(rows.ordinary.report.reviewedSourceSha256,null);assert.match(rows.reviewed.report.reviewedSourceSha256,/^[a-f0-9]{64}$/u);
assert.deepEqual(rows.ordinary.contract,rows.reviewed.contract);
clean();const comparison=canonicalJson({candidate,verifier,toolchain,sources,rows});
await writeFile(join(out,"comparison.json"),comparison,{flag: "wx"});console.log(suite+" checked: "+sha256(comparison));

/** @file Build Ticket and incoming-function consumers once per independent build and author route. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runFiveBrowserEngines} from "./lib/candidate-five-browser.mjs";
import {checkExchangeInputs,exchangeTarget} from "./lib/repaired-npm-exchange-inputs.mjs";
import {ticketSourceTree} from "./lib/candidate-ticket-replay.mjs";
import {checkTicketBrowser,checkTicketReport,ticketContract,ticketFiles,ticketSuites} from "./lib/candidate-ticket.mjs";

const {args,candidate,repair}=exchangeTarget(process.argv.slice(2));
const [checkout,dest,...extra]=args;assert.ok(checkout && dest && !extra.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const git=(...xs)=>execFileSync("git",xs,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),req=createRequire(join(cwd,"package.json")),pw=req("playwright");
const {buildIncomingFunctionPackage,compareIncomingPackages,verifyIncomingFunction}=await load("tests/helpers/npm-incoming-package.mjs");
const {ownedDotnetCallbacksReviewedIr}=await load("tests/helpers/owned-dotnet-callback-fixture.mjs");
const {runFiveInstalledNpm}=await load("tests/helpers/npm-five-installed.mjs");
const {ledgerFrameworkArchives}=await load("tests/helpers/javascript-ledger-delivery.mjs");
const {startSiteServer}=await load("site/serve.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const files={},sources={},inputs={};
const source=async path=>{const b=git("show",candidate+":"+path);assert.deepEqual(b,await readFile(join(cwd,path)));return sha256(b);};
for(const path of ["tests/helpers/npm-incoming-package.mjs","tests/helpers/npm-five-installed.mjs","tests/helpers/owned-dotnet-callback-fixture.mjs","tests/fixtures/onboarding/owned-dotnet-callables/Owned.lean"]) inputs[path]=await source(path);
for(const suite of ticketSuites)
{
	files[suite]={};sources[suite]={};
	for(const [name,rel] of Object.entries(ticketFiles(suite)))
	{const path="tests/fixtures/"+rel;sources[suite][name]=await source(path);files[suite][name]=join(cwd,path);}
}
const expected=ticketContract(ownedDotnetCallbacksReviewedIr());
const toolchain={node: process.version,typescript: req("typescript/package.json").version,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js"))),playwright: req("playwright/package.json").version};
assert.match(toolchain.node,/^v22\.\d+\.\d+$/u);
if(dest==="--preflight")
{
	if(repair)
	{
		const trees=[];
		for(const route of ["ordinary","reviewed"])
		{
			const dir=await mkdtemp(join(tmpdir(),"ticket-source-"));
			try
			{trees.push(await ticketSourceTree(dir,route,p=>git("show",candidate+":"+p)));}
			finally
			{await rm(dir,{recursive: true});}
		}
		checkExchangeInputs("ticket",{trees,sources,inputs});
	}
	console.log("Candidate inputs, both installed clients, tool imports and reviewed Ticket/closure types verified");process.exit(0);
}
for(const name of ["LEAN_BRIDGE_LEAN_PREFIX","LEAN_BRIDGE_RUNTIME_ROOT","LEAN_BRIDGE_JS_EMSDK","LEAN_BRIDGE_JS_TARGET_RUNTIME"]) assert.ok((await stat(process.env[name])).isDirectory(),name);
const out=resolve(dest);await mkdir(out);const rows={};
for(const route of ["ordinary","reviewed"])
{
	const routeDir=join(out,route);await mkdir(routeDir);let first;
	for(const pass of ["first","second"])
	{
		const dir=join(routeDir,pass);await mkdir(dir);const handoff=join(dir,"handoff");
		const author=await mkdtemp(join(tmpdir(),"lb-ticket-author-"));
		try
		{console.log(route,pass,"build");await buildIncomingFunctionPackage({work: author,set: handoff,route});}
		finally
		{await rm(author,{recursive: true});}
		await assert.rejects(stat(author),{code: "ENOENT"});
		const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),consumers={};
		for(const suite of ticketSuites)
		{
			const work=await mkdtemp(join(tmpdir(),"lb-ticket-consumer-"));
			try
			{
				console.log(route,pass,suite,"installed JS, emitted TS and three engines");let contract;
				const verify=(model,ir,profile,r)=>{contract=ticketContract(ir);return verifyIncomingFunction(model,ir,profile,r);};
				const frameworks=await ledgerFrameworkArchives(work);
				const report=await runFiveInstalledNpm({work,set: handoff,route,name: "owned-aggregates",files: files[suite],frameworks,verify});
				assert.deepEqual(contract,expected);assert.equal(report.route,route);assert.equal(report.receiptSha256,result.receiptSha256);
				assert.deepEqual(report.archives,receipt.packages.map(p=>p.artifacts[0]));checkTicketReport(suite,report,sources[suite]);
				for(const n of ["-app","-handoff"]) await assert.rejects(stat(join(work,route+n)),{code: "ENOENT"});
				const engines=await runFiveBrowserEngines(join(work,route+"-site"),pw,startSiteServer,r=>checkTicketBrowser(suite,r));
				consumers[suite]={report,contract,engines};
			}
			finally
			{await rm(work,{recursive: true});}
		}
		await writeFile(join(dir,"consumers.json"),canonicalJson(consumers),{flag: "wx"});
		if(first) assert.deepEqual(consumers,first);else first=consumers;
	}
	rows[route]=first;
}
const pairs={};for(const suite of ticketSuites) pairs[suite]=compareIncomingPackages(rows.ordinary[suite].report,rows.reviewed[suite].report);
assert.deepEqual(pairs.ticket,pairs.incoming);clean();
const raw=canonicalJson({candidate,verifier,toolchain,inputs,sources,rows,pair: pairs.ticket});
await writeFile(join(out,"comparison.json"),raw,{flag: "wx"});console.log("npm-ticket checked: "+sha256(raw));

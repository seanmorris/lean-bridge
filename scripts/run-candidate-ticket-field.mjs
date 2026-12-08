/** @file Exercise a resource-valued field in five npm installations without rebuilding Lean, the Wasm or the runtime. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectFiveHandoff} from "./lib/candidate-five-handoff.mjs";
import {runFiveBrowserEngines} from "./lib/candidate-five-browser.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {ticketFieldContract,ticketFieldResult,checkTicketFieldBrowser} from "./lib/candidate-ticket-field.mjs";

const [candidate,dest,mode,...extra]=process.argv.slice(2);assert.ok(candidate && dest && (!mode || mode==="--node-only") && !extra.length);
const cwd=await realpath(candidate),local=fileURLToPath(new URL("../",import.meta.url)),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),req=createRequire(join(cwd,"package.json"));
const {verifyIncomingFunction}=await load("tests/helpers/npm-incoming-package.mjs"),{ledgerFrameworkArchives}=await load("tests/helpers/javascript-ledger-delivery.mjs");
const {runFiveInstalledNpm}=await load("tests/helpers/npm-five-installed.mjs"),{startSiteServer}=await load("site/serve.mjs");
const name="npm-ticket",evidence=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),raw=await readFile(new URL(name+".json",evidence)),prev=JSON.parse(raw),ledger=JSON.parse(await readFile(new URL("ledger.json",evidence)));
assert.equal(sha256(raw),ledger.npmTicket.sha256);assert.deepEqual([prev.candidate,prev.verifier,prev.scope],[corpusCandidate,fiveProducers[name].verifier,"installed-npm-ticket"]);
const {a,lane,job,log}=fiveOriginal(name,prev.hosted.run);assert.deepEqual([a.id,a.size_in_bytes,a.digest,job.id,sha256(log)],[prev.hosted.upload,prev.hosted.bytes,prev.hosted.digest,prev.hosted.job,prev.log]);
const files={},sources={};
for(const file of ["calls.mjs","calls.d.mts","typed.mts","page.mjs","worker.mjs","observer.mjs"])
{
	const original=file==="observer.mjs"?"structured-types/tariff-observer.mjs":["page.mjs","worker.mjs"].includes(file)?"javascript-host-record/"+file:null;
	const path=original?join(cwd,"tests/fixtures",original):join(local,"tests/fixtures/candidate-ticket-field",file),bytes=await readFile(path);
	if(original)assert.deepEqual(git("show",corpusCandidate+":tests/fixtures/"+original),bytes);files[file]=path;sources[file]=sha256(bytes);
}
const tools={typescript: req("typescript/package.json").version,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js"))),playwright: req("playwright/package.json").version,node: process.version};
assert.deepEqual([tools.typescript,tools.compiler],[prev.toolchain.typescript,prev.toolchain.compiler]);
const verifier=process.env.GITHUB_SHA??null;if(!mode)assert.match(verifier,/^[0-9a-f]{40}$/u);
const rows=[];await withBoundedCandidateArchive(a,null,lane.maxMiB,async original=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	for(const route of ["ordinary","reviewed"])
	{
		const donor=prev.rows.find(r=>r.route===route),work=await mkdtemp(join(tmpdir(),"ticket-field-")),set=join(original,route,"first","handoff");
		try
		{
			let contract;for(const pass of ["first","second"])
			{
				const dir=join(original,route,pass),old=JSON.parse(await readFile(join(dir,"consumers.json"))).ticket.report;assert.equal(sha256(canonicalJson(old)),donor.consumers.ticket.report);
				const f=await inspectFiveHandoff(join(dir,"handoff"),old,route,donor.sourceTree,join(work,pass),{name: "owned-aggregates",verify: verifyIncomingFunction,contract: ticketFieldContract});
				for(const k of ["receipt","sourceTree","binding","runtimeIdentity","component","runtime","declarations","core","main","reviewed","identity"])assert.deepEqual(f[k],donor[k],k);
				if(contract)assert.deepEqual(f.contract,contract);contract=f.contract;
			}
			const row={route,contract,receipt: donor.receipt,sourceTree: donor.sourceTree,component: donor.component,runtime: donor.runtime,binding: donor.binding};
			const stub={sourceHashes: sources,receiptSha256: row.receipt,node: ticketFieldResult(false),typescript: ticketFieldResult(false)};
			row.placed=await replayFiveConsumers(set,stub,cwd,tools,files,false,p=>p);
			if(!mode)
			{
				const frameworks=await ledgerFrameworkArchives(work),verify=(model,ir,profile,r)=>{assert.deepEqual(ticketFieldContract(ir),contract);return verifyIncomingFunction(model,ir,profile,r);};
				const report=await runFiveInstalledNpm({work,set,route,name: "owned-aggregates",files,frameworks,verify});
				assert.deepEqual([report.node,report.typescript,report.receiptSha256,report.sourceHashes,report.installedBytes],[stub.node,stub.typescript,row.receipt,sources,[donor.core,donor.main].sort()]);
				checkTicketFieldBrowser(report.browser);row.browser=report.browser;row.wasm=report.installedBytes;
				row.engines=await runFiveBrowserEngines(join(work,route+"-site"),req("playwright"),startSiteServer,checkTicketFieldBrowser);
			}
			rows.push(row);console.log(route+" installed Ticket field "+sha256(canonicalJson(row)));
		}
		finally
		{await rm(work,{recursive: true});}
	}
});
clean();const bytes=canonicalJson({schemaVersion: 1,scope: mode?"ticket-field-node-only":"installed-ticket-field",candidate: corpusCandidate,verifier,parent: sha256(raw),original: prev.hosted,tools,sources,rows});
await writeFile(output,bytes,{flag: "wx"});console.log("Ticket field receipt "+sha256(bytes));

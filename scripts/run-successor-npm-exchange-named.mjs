/** @file Qualify public downstream JavaScript, TypeScript and browser calls without manually installing Lean's runtime. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {applicationFiles,checkApplicationReport} from "./lib/candidate-application-callback.mjs";
import {tariffFiles,checkTariffReport} from "./lib/candidate-tariff.mjs";
import {ticketFiles,ticketSuites,checkTicketReport} from "./lib/candidate-ticket.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",product=repair?workshopPackageProduct:successorNpmProduct;
const [checkout,suite,folder,...extra]=repair?args.slice(1):args;assert.ok(checkout&&folder&&!extra.length);
assert.ok(["ticket","tariff","application-callbacks"].includes(suite));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),verifier=process.env.GITHUB_SHA;
assert.match(verifier,/^[0-9a-f]{40}$/u);const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const ticket=suite==="ticket",application=suite==="application-callbacks",names=ticket?ticketSuites:[suite],rows={};
const pkg=ticket?"owned-aggregates":"@example/tariff-quotes",files={},sources={};
for(const name of names)
{
	files[name]=ticket?ticketFiles(name):application?applicationFiles:tariffFiles;sources[name]={};
	for(const [dest,file] of Object.entries(files[name]))sources[name][dest]=sha256(git("show",product+":tests/fixtures/"+file));
}
if(folder==="--preflight")
{console.log(suite+": verified public calls for by-name resolution");process.exit(0);}
const json=async path=>{const raw=await readFile(path),o=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(o));return o;};
const root=await realpath(folder),original=await json(join(root,"comparison.json"));assert.deepEqual([original.candidate,original.verifier],[product,verifier]);
for(const route of ["ordinary","reviewed"])
{
	const dir=join(root,route),handoff=join(dir,"first/handoff"),other=join(dir,"second/handoff");
	const release=async p=>readVerifiedPackageSetReceipt({receiptPath: join(p,"package-set-receipt.json")});
	const {receipt,result}=await release(handoff);assert.deepEqual(await release(other),{receipt,result});
	const observed=original.rows[route];for(const pass of ["first","second"])assert.deepEqual(await json(join(dir,pass,"consumers.json")),observed);
	rows[route]={};
	for(const name of names)
	{
		const {report,engines}=ticket?observed[name]:observed;assert.equal(report.receiptSha256,result.receiptSha256);
		if(ticket)checkTicketReport(name,report,sources[name]);else (application?checkApplicationReport:checkTariffReport)(report,sources[name]);
		const node=await replayFiveConsumers(handoff,report,cwd,original.toolchain,files[name],false,undefined,installSuccessorNpmSetByName);
		const browsers=await runNamedExchangeBrowsers({cwd,handoff,files: files[name],pkg,report,engines});
		assert.deepEqual(node.resolved,browsers.plain.resolved);
		rows[route][name]={receipt: result.receiptSha256,node,browsers};console.log(route+"/"+name+" closed-feed calls "+sha256(canonicalJson(rows[route][name])));
	}
}
clean();const raw=canonicalJson({scope: repair?"repaired-by-name-npm-exchange":"successor-by-name-npm-exchange",product,verifier,suite,comparison: sha256(canonicalJson(original)),rows});
await writeFile(join(root,"by-name.json"),raw,{flag: "wx"});console.log(suite+" public-name replay "+sha256(raw));

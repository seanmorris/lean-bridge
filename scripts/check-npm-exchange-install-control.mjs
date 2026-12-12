/** @file Test component-only downstream resolution with the frozen Ticket package; never credit it to a successor. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,readFile,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {ticketFiles,ticketSuites,checkTicketReport} from "./lib/candidate-ticket.mjs";
import {installSuccessorNpmSetByName} from "./lib/successor-npm-name-install.mjs";
import {runNamedExchangeBrowsers} from "./lib/successor-npm-exchange-browser.mjs";

const [checkout,mode,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length&&(mode===undefined||mode==="--with-browsers"));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),successorNpmProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const control=execFileSync("git",["show","HEAD:docs/evidence/candidate-226b7fe8/npm-ticket.json"],{cwd: new URL("../",import.meta.url)});assert.equal(sha256(control),"7ed5f89b71ec64f71ccba1bfce3e1532e1fca5cf12972e48d80ac77b4a4b0123");
const {candidate,comparison,hosted: h,sources}=JSON.parse(control);assert.equal(candidate,corpusCandidate);
const load=p=>import(pathToFileURL(join(cwd,p)).href),lock=JSON.parse(git("show","HEAD:package-lock.json"));
await withBoundedCandidateArchive({id: h.upload,digest: h.digest,size_in_bytes: h.bytes},null,32,async root=>{
	const raw=await readFile(join(root,"comparison.json"));assert.equal(sha256(raw),comparison);
	const o=JSON.parse(raw),handoff=join(root,"ordinary/first/handoff");let plain;
	for(const suite of ticketSuites)
	{
		const report=o.rows.ordinary[suite].report;checkTicketReport(suite,report,sources[suite]);
		const record=await replayFiveConsumers(handoff,report,cwd,o.toolchain,ticketFiles(suite),false,undefined,installSuccessorNpmSetByName);
		if(plain)assert.deepEqual(record.resolved,plain);else plain=record.resolved;
		console.log("Frozen "+suite+": component-only Node and strict TypeScript outputs match before and after relocation");
		if(mode)
		{
			const observed=await runNamedExchangeBrowsers({cwd,handoff,files: ticketFiles(suite),pkg: "owned-aggregates",report,engines: o.rows.ordinary[suite].engines});
			assert.deepEqual(observed.plain.resolved,plain);
			console.log("Frozen "+suite+": ordinary page/worker and React installations both passed before and after site relocation in "+Object.keys(observed.plain.first).join(", "));
		}
	}
	const scratch=await mkdtemp(join(tmpdir(),"npm-exchange-framework-"));
	try
	{
		const app=join(scratch,"app"),base=join(scratch,"feed");await mkdir(app);
		const {browserFrameworkArchives}=await load("tests/helpers/type-corpus-browser.mjs");
		const react=await installSuccessorNpmSetByName(app,handoff,"owned-aggregates",{base,framework: await browserFrameworkArchives(base),lock});
		assert.deepEqual(plain.direct,{"owned-aggregates": "1.0.0"});assert.deepEqual(react.direct,{...plain.direct,react: lock.packages["node_modules/react"].version,"react-dom": lock.packages["node_modules/react-dom"].version});
		for(const [key,value] of Object.entries(plain.packages))assert.deepEqual(react.packages[key],value);
		assert.ok(react.packages.scheduler);console.log("Frozen React package graph: runtime and scheduler are transitive; no successor coverage claimed");
	}
	finally
{await rm(scratch,{recursive: true});}
});

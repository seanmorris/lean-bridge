/** @file Independently verify the original candidate's two installed Ticket clients on both build routes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareIncomingPackages} from "../tests/helpers/npm-incoming-package.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {replayFiveConsumers} from "./lib/candidate-five-replay.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {ticketFiles,ticketSuites} from "./lib/candidate-ticket.mjs";
import {inspectTicketHandoff,ticketSourceTree} from "./lib/candidate-ticket-replay.mjs";

const suite="npm-ticket",{verifier}=fiveProducers[suite];
const [checkout,id,dest,zip,...extra]=process.argv.slice(2);assert.ok(checkout && dest && !extra.length);
const cwd=await realpath(checkout),output=resolve(dest),git=(...xs)=>execFileSync("git",xs,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {a,lane,run,job,log,events}=fiveOriginal(suite,id),inputs={},sources={};
const sum=async p=>{const b=blob(p);assert.deepEqual(b,await readFile(join(cwd,p)));return sha256(b);};
for(const p of ["tests/helpers/npm-incoming-package.mjs","tests/helpers/npm-five-installed.mjs","tests/helpers/owned-dotnet-callback-fixture.mjs","tests/fixtures/onboarding/owned-dotnet-callables/Owned.lean"]) inputs[p]=await sum(p);
for(const client of ticketSuites)
{sources[client]={};for(const [k,v] of Object.entries(ticketFiles(client))) sources[client][k]=await sum("tests/fixtures/"+v);}
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),o=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(o));
	assert.deepEqual(events.filter(s=>s.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	assert.deepEqual([o.candidate,o.verifier,o.inputs,o.sources],[candidate,verifier,inputs,sources]);
	assert.deepEqual(Object.keys(o.rows).sort(),["ordinary","reviewed"]);assert.match(o.toolchain.node,/^v22\.\d+\.\d+$/u);
	for(const k of ["typescript","playwright"]) assert.match(o.toolchain[k],/^\d+\.\d+\.\d+$/u);
	const rows=[];
	for(const route of ["ordinary","reviewed"])
	{
		let first;
		for(const pass of ["first","second"])
		{
			const dir=join(root,route,pass),scratch=await mkdtemp(join(tmpdir(),"lb-ticket-check-"));
			try
			{
				const b=await readFile(join(dir,"consumers.json")),checks=JSON.parse(b);assert.equal(b.toString(),canonicalJson(o.rows[route]));
				for(const client of ticketSuites) assert.equal(events.filter(s=>s===route+" "+pass+" "+client+" installed JS, emitted TS and three engines").length,1);
				const tree=await ticketSourceTree(scratch,route,blob);
				const fact=await inspectTicketHandoff(join(dir,"handoff"),route,tree,scratch,checks,sources);
				if(first) assert.deepEqual(fact,first);else first=fact;
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
		for(const client of ticketSuites)
		{
			const report=o.rows[route][client].report;
			first.consumers[client].replay=await replayFiveConsumers(join(root,route,"first/handoff"),report,cwd,o.toolchain,ticketFiles(client));
		}
		rows.push(first);
	}
	for(const client of ticketSuites) assert.deepEqual(compareIncomingPackages(o.rows.ordinary[client].report,o.rows.reviewed[client].report),o.pair);
	for(const k of ["runtime","runtimeIdentity","main"]) assert.equal(rows[0][k],rows[1][k],k);
	for(const k of ["receipt","sourceTree","component"]) assert.notEqual(rows[0][k],rows[1][k],k);
	clean();const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const compact=canonicalJson({schemaVersion: 1,scope: "installed-"+suite,candidate,verifier,hosted,toolchain: o.toolchain,inputs,sources,pair: o.pair,rows,log: sha256(log),comparison: sha256(raw)});
	await writeFile(output,compact,{flag: "wx"});console.log("npm-ticket replay: "+sha256(compact));
});

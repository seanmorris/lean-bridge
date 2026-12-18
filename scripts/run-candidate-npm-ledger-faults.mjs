/** @file Test typed failures and terminal retirement on two authenticated, already shipped npm packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {ledgerArchive} from "./lib/candidate-ledger-contract.mjs";
import {ledgerPeerKit,runLedgerFaultClients} from "./lib/candidate-ledger-fault-clients.mjs";
import {faultDigest} from "./lib/candidate-ledger-fault-contract.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,target,mode,...rest]=process.argv.slice(2);assert.ok(checkout && target && !rest.length && (!mode || mode==="--node-only"));
const cwd=await realpath(checkout),dest=resolve(target),verifierRoot=fileURLToPath(new URL("../",import.meta.url));
const git=(d,...xs)=>execFileSync("git",xs,{cwd: d}),clean=()=>{
	assert.equal(git(cwd,"rev-parse","HEAD").toString().trim(),candidate);
	assert.equal(git(cwd,"status","--porcelain","--untracked-files=no").length,0);
};
clean();const verifier=git(verifierRoot,"rev-parse","HEAD").toString().trim();
if(!mode) assert.equal(process.env.GITHUB_SHA,verifier);
const evidence=name=>git(verifierRoot,"show",verifier+":docs/evidence/candidate-226b7fe8/"+name+".json");
const ledger=JSON.parse(evidence("ledger"));assert.equal(ledger.candidate,candidate);
const parents={},uploads=[],previous=[];
for(const [name,k] of [["npm-ledger","npmLedger"],["npm-ticket","npmTicket"]])
{
	const pin=ledger[k],raw=evidence(name),r=JSON.parse(raw),producer=fiveProducers[name];assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([r.candidate,r.verifier,r.scope],[candidate,producer.verifier,"installed-"+name]);
	const {a,job,log}=fiveOriginal(name,producer.run);assert.equal(r.log,sha256(log));
	assert.deepEqual([a.id,a.digest,a.size_in_bytes],[pin.upload,pin.digest,r.hosted.bytes]);
	assert.deepEqual(r.hosted,{run: producer.run,job: job.id,attempt: 1,conclusion: "success",upload: a.id,bytes: a.size_in_bytes,digest: a.digest});
	parents[name]={receipt: pin.sha256,hosted: r.hosted};previous.push(r);uploads.push(a);
}
const rows=[];
await withBoundedCandidateArchive(uploads[0],null,64,ledgerRoot=>withBoundedCandidateArchive(uploads[1],null,64,async callbackRoot=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	for(const route of ["ordinary","reviewed"])
	{
		const [l,t]=previous.map(r=>r.rows.find(row=>row.route===route)),sets=pass=>[join(ledgerRoot,route,pass),join(callbackRoot,route,pass,"handoff")];
		// Match both original, independently built package sets, not just their names.
		const receipts=[l.facts.receipt,t.receipt],archives=[l.facts.component.sha256,t.component,t.runtime];
		assert.equal(l.facts.runtime.sha256,t.runtime);assert.equal(l.facts.core,t.main);assert.equal(l.facts.runtimeIdentity,t.runtimeIdentity);
		for(const pass of ["first","second"])
		{
			const pair=sets(pass),facts=await ledgerArchive(pair[0],route),kit=await ledgerPeerKit(pair);
			assert.deepEqual(facts,l.facts);assert.deepEqual(kit.receipts,receipts);
			assert.deepEqual(kit.packages.map(p=>p.digest),archives);assert.equal(kit.identity,t.runtimeIdentity);
		}
		const work=await mkdtemp(join(tmpdir(),"lb-ledger-faults-"));
		try
		{
			const actual=await runLedgerFaultClients({cwd,work,sets: sets("first"),nodeOnly: Boolean(mode)});
			assert.deepEqual(actual.archives,archives);assert.deepEqual(actual.receipts,receipts);
			assert.equal(actual.runtimeIdentity,t.runtimeIdentity);
			if(!mode) assert.deepEqual(actual.wasm,[l.facts.wasm,t.core,t.main,faultDigest].sort());
			rows.push({route,...actual});console.log(route+" verified original peer retirement "+sha256(canonicalJson(actual)));
		}
		finally
		{await rm(work,{recursive: true});}
	}
}));
clean();const report=canonicalJson({schemaVersion: 1,scope: mode?"npm-ledger-faults-node-only":"installed-npm-ledger-faults",candidate,verifier,parents,rows});
await writeFile(dest,report,{flag: "wx"});console.log("Ledger fault delivery: "+sha256(report));

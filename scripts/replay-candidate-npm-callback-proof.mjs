/** @file Replay proof erasure at the public callback boundary of an already admitted candidate package. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackProofBase,callbackProofBrowsers,inspectProofHandoff,proofBase,proofName,proofCaller,proofLean} from "./lib/candidate-npm-callback-proof.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {runStrictCallbackProofCaller} from "./lib/candidate-ts-records.mjs";

const [output,zip,...extra]=process.argv.slice(2);assert.ok(output && !extra.length,"Expected a fresh output file and optional original ZIP");
const doc=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",doc));
const ledger=JSON.parse(read("ledger")),base=callbackProofBase(ledger,read),h=base.hosted;
const git=p=>execFileSync("git",["show",candidate+":"+p]);
const lean=git("tests/fixtures/onboarding/callback-checked-records/CallbackCheckedRecords.lean");
const caller=git("tests/fixtures/callback-checked-record-consumers/javascript.mjs");assert.equal(sha256(lean),proofLean);assert.equal(sha256(caller),proofCaller);
assert.ok(caller.toString().includes('deep(value, interval(1n, 3n), "host argument projects the proof-backed interval")'));
await withBoundedCandidateArchive({id: h.upload,size_in_bytes: h.bytes,digest: h.digest},zip,100,async root=>{
	assert.equal(sha256(await readFile(join(root,"comparison.json"))),base.comparison);const rows=[];
	for(const p of base.rows)
	{
		const passes={};let archived;
		for(const pass of ["first","second"])
		{
			const records=join(root,pass,"records"),dir=join(records,p.route),raw=await readFile(join(records,"report.json"));
			assert.equal(sha256(raw),base.originals[pass].checks.report);
			const report=JSON.parse(raw);assert.equal(report.producerCommit,candidate);const x=report.routes[p.route];
			assert.deepEqual(x.node,{checks: 26,rejections: 12,callbackCalls: 5,relocations: 2});assert.equal(x.typescript,true);
			const handoff=join(dir,"handoff");const facts=await inspectProofHandoff(handoff,p,lean);
			assert.deepEqual(JSON.parse(await readFile(join(handoff,"component-package-receipt.json"))),x.receipt);
			if(archived) assert.deepEqual(facts,archived);else archived=facts;
			for(const obs of x.browsers) assert.deepEqual(JSON.parse(await readFile(join(dir,obs.profile+".json"))),obs);
			passes[pass]={report: sha256(raw),browsers: callbackProofBrowsers(x.browsers,p.route,candidate)};
		}
		const typed=await runStrictCallbackProofCaller(join(root,"first","records",p.route,"handoff"));
		assert.deepEqual([typed.receiptSha256,typed.component,typed.runtime,typed.compilerSha256],[p.receipt,p.component,p.runtime,p.typed.compilerSha256]);
		rows.push({route: p.route,receipt: p.receipt,...archived,passes,typed});
	}
	const bytes=canonicalJson({schemaVersion: 1,scope: proofName,candidate,parent: sha256(read(proofBase)),lean: proofLean,caller: proofCaller,hosted: h,rows});
	await writeFile(output,bytes,{flag: "wx"});console.log("Checked callback proof erasure: "+sha256(bytes));
});

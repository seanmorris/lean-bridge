/** @file Authenticate the terminal Ledger job and replay both uploaded package sets offline. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {checkLedgerSchedule,replayLedgerPackages} from "./lib/candidate-ledger-replay.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,id,dest,zip,...extra]=process.argv.slice(2);assert.ok(checkout && id && dest && !extra.length);
const cwd=await realpath(checkout),out=resolve(dest),clean=()=>{
	assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),candidate);
	assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);
};clean();
const suite="npm-ledger",{a,lane,run,job,log,events}=fiveOriginal(suite,id),{verifier}=fiveProducers[suite];
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),comparison=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(comparison));
	checkLedgerSchedule(events,sha256(raw));const replay=await replayLedgerPackages(cwd,root,comparison);clean();
	const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const receipt=canonicalJson({schemaVersion: 1,scope: "installed-"+suite,candidate,verifier,hosted,log: sha256(log),comparison: sha256(raw),...replay});
	await writeFile(out,receipt,{flag: "wx"});console.log("Ledger replay: "+sha256(receipt));
});

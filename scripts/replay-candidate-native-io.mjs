/** @file Replay one authentic installed native IO upload. Write a new receipt only after all checks pass. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpath,writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { nativeIoSuites } from "./lib/candidate-native-io.mjs";
import { assertNativeIoOrigin,ioProducer } from "./lib/candidate-native-io-origin.mjs";
import { replayNativeIo } from "./lib/candidate-native-io-replay.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [checkout,suite,out,zip,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(nativeIoSuites,suite) && out && !extra.length);
const cwd=await realpath(checkout),output=resolve(out),saved=zip && await realpath(zip);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);clean();
const api=p=>JSON.parse(corpusApi(p)),lane=ioProducer(suite),run=api("runs/"+lane.run);assert.equal(run.status,"completed","Waiting for terminal native IO evidence");
const job=api("jobs/"+lane.job),listing=api("runs/"+lane.run+"/artifacts?per_page=100");assert.equal(listing.total_count,listing.artifacts.length);assert.ok(listing.total_count<=(suite==="journal-rust" ? 1 : 7));
const matches=listing.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(matches.length,1);
const a=api("artifacts/"+matches[0].id);assert.equal(a.id,matches[0].id);assertNativeIoOrigin(suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
await withBoundedCandidateArchive(a,saved,256,async root=>{
	const data=await replayNativeIo(root,suite,events,p=>git("show",corpusCandidate+":"+p));clean();
	const hosted={run: run.id,job: job.id,conclusion: job.conclusion,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
	const receipt=canonicalJson({schemaVersion: 1,scope: "installed-native-io",candidate: corpusCandidate,verifier: lane.verifier,hosted,log: sha256(log),...data});
	await writeFile(output,receipt,{flag: "wx"});console.log(suite+" replay: "+sha256(receipt));
});

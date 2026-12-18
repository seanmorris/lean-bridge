/** @file Replay both builds of all three repaired field components and independently resolve each public coordinate. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {stripVTControlCharacters} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {jvmFieldSuites} from "./lib/candidate-jvm-corpus.mjs";
import {repairedJvmCorpusLane} from "./lib/successor-jvm-corpus.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {replayJvmArchive} from "./lib/successor-jvm-archive.mjs";
import {loggedSharedArchives,withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {jvmFieldPass} from "./lib/repaired-jvm-field-pass.mjs";
import {repairedJvmFieldProducer,repairedJvmFieldInventory} from "./lib/repaired-jvm-field-inventory.mjs";
const [checkout,runId,jobId,out,...extra]=process.argv.slice(2),run=Number(runId),job=Number(jobId);
assert.ok(checkout&&out&&[run,job].every(n=>Number.isSafeInteger(n)&&n>0)&&!extra.length);
const lane={...repairedJvmCorpusLane,run,job,verifier: repairedJvmFieldProducer,tag: "repaired-jvm-fields",only: "jvm-field-corpus",title: "Install repaired Java and Kotlin fields by Maven coordinate"};
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),product=lane.artifactProduct;
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {a,log,events}=singleSuccessorUpload(lane),lines=events.map(stripVTControlCharacters),sharedArchives=loggedSharedArchives(lines,true);
assert.ok(lines.some(l=>/^Lean \(version 4\.32\.2, .*commit f3b06c705e6c85f5314019d5d3baab0fec5b580c[,)]/u.test(l)));
const fixtures=Object.keys(jvmFieldSuites),markers=fixtures.flatMap(f=>[f+" first started",f+" second started",f+" second shared original archives "+sharedArchives[f]]);
assert.deepEqual(lines.filter(l=>markers.includes(l)),markers);
const suites={},results={},comparison=await withRepairedMavenInstaller(install=>replayJvmArchive(a,null,fixtures,async(f,pass,dir)=>{
	const test=sha256(git("show",product+":tests/jvm-"+f+".test.mjs"));
	const {rows,routes,positions,restores,original}=await jvmFieldPass(dir,f,test,pass==="first"?install:null);
	if(pass==="first")
	{results[f]=rows;suites[f]={routes,positions,restores,originals: {first: original}};}
	else
	{
		assert.deepEqual([rows,routes,positions,restores],[results[f],suites[f].routes,suites[f].positions,{}]);
		suites[f].originals.second=original;
	}
},sharedArchives));
assert.equal(comparison.toString(),canonicalJson({candidate: product,verifier: lane.verifier,results,failures: []}));clean();
const hosted={run,job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const r={scope: "repaired-jvm-installed-field-corpus",product,verifier: lane.verifier,hosted,sharedArchives,comparison: sha256(comparison),suites};
const old=await readFile(new URL("../docs/evidence/successor-c601940/jvm-fields-hosted.json",import.meta.url));
const facts=repairedJvmFieldInventory(old,r);await writeFile(out,canonicalJson({...r,...facts}),{flag: "wx"});console.log(facts.positions.length+" installed fields; six relocated Maven handoffs independently resolved");

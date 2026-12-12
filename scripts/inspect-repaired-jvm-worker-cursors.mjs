/** @file Reopen both repaired Maven releases and identify the cursor APIs exercised by the original applications. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {jvmCursorPackage,jvmCursorSources} from "./lib/candidate-jvm-worker-cursors.mjs";
import {readJvmWorkerHandoff} from "./lib/candidate-jvm-worker-evidence.mjs";
import {repairedJvmWorkerBuildReceipt} from "./lib/repaired-jvm-worker-inventory.mjs";
const [cwd,dest,...extra]=process.argv.slice(2);assert.ok(cwd&&dest&&!extra.length);
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
const old=await raw("candidate-226b7fe8/jvm-workers"),parent=await raw("package-repair-f3376a0/jvm-worker-builds"),r=repairedJvmWorkerBuildReceipt(old,parent);
const prior=await raw("candidate-226b7fe8/jvm-async-iterators");assert.equal(sha256(prior),"a5d5c713b0348ce27c15ea71c9c9eef60b5b43f2477a4e1b7e8029e9d187eb3c");
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),r.candidate);
const historical=JSON.parse(prior),routes={};
const inputs=jvmCursorSources(file=>execFileSync("git",["show",r.candidate+":tests/fixtures/jvm-host-workers/"+file],{cwd}));
assert.deepEqual(inputs,historical.inputs);
for(const route of ["ordinary","reviewed"])
{
	const pinned=r.hosted.uploads[route],a=JSON.parse(corpusApi("artifacts/"+pinned.id));
	assert.deepEqual([a.id,a.size_in_bytes,a.digest,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[pinned.id,pinned.bytes,pinned.digest,r.hosted.run,r.verifier,false]);
	await withBoundedCandidateArchive(a,null,160,async root=>{
		let observed;
		const p=await readJvmWorkerHandoff(root,route,members=>{observed=jvmCursorPackage(members);});
		assert.deepEqual(p,r.packs[route]);
		const {facades,sites}=historical.routes[route];assert.deepEqual(observed,{facades,sites});
		routes[route]={upload: pinned.id,jar: p.artifacts[0].sha256,pom: p.artifacts[1].sha256,receipt: p.receipt,...observed};
	});
}
const data={scope: "repaired-jvm-worker-cursor-interfaces",candidate: r.candidate,builds: sha256(parent),inputs,routes};
await writeFile(dest,canonicalJson(data),{flag: "wx"});console.log("Verified repaired Java and Kotlin cursor interfaces: "+sha256(canonicalJson(data)));

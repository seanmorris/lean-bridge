/** @file Authenticate and replay the two original C/C++ uploads one at a time. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {nativeSignatureRoutes,nativeSignatureVerifier,replayNativeSignatureRoute} from "./lib/candidate-native-specialization-replay.mjs";

const [checkout,runId,jobId,dest,...rest]=process.argv.slice(2);
assert.ok(checkout && dest && /^\d+$/u.test(runId) && /^\d+$/u.test(jobId) && !rest.length);
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run);
assert.deepEqual([run.id,job.id],[Number(runId),Number(jobId)]);
const list=api("runs/"+runId+"/artifacts?per_page=100");assert.equal(list.total_count,2);assert.equal(list.artifacts.length,2);
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const routes=[],uploads={};for(const route of nativeSignatureRoutes)
{
	const suite="native-specializations-"+route,finish="Retain "+(route==="ordinary-source"?"ordinary-source":"reviewed-IR")+" native packages and installed calls";
	const lane={only: suite,host: "native",tag: "native-specializations",workflow: "candidate-native-specializations.yml",title: "Installed finite Lean specializations in C and C++",setup: ["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native compilers"],execution: "Build twice per route and execute both relocated native clients",uploadStep: finish,requireSuccess: true,maxMiB: 180,verifier: nativeSignatureVerifier,run: Number(runId),job: Number(jobId)};
	const chosen=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(chosen.length,1);
	const a=api("artifacts/"+chosen[0].id);assert.equal(a.id,chosen[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	routes.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,root=>replayNativeSignatureRoute(root,route,p=>git("show",corpusCandidate+":"+p),events)));
}
const [a,b]=routes;for(const k of ["sourceTree","model","receipt"]) assert.notEqual(a[k],b[k]);assert.deepEqual(a.sources,b.sources);
assert.equal(new Set(routes.flatMap(r=>r.archives.map(x=>x.sha256))).size,4);
clean();const receipt=canonicalJson({schemaVersion: 1,scope: "installed-native-specializations",candidate: corpusCandidate,verifier: nativeSignatureVerifier,hosted: {run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads},log: sha256(log),routes});
await writeFile(output,receipt,{flag: "wx"});console.log("native specializations replay: "+sha256(receipt));

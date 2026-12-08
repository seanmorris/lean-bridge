/** @file Verify the two original uploads from the pinned Python, Ruby and Rust bounded-value producer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {replayLanguageFinRoute} from "./lib/candidate-language-fin-replay.mjs";
import {finReplayLane} from "./lib/candidate-fin-replay-lanes.mjs";
import {finLanguageRoutes} from "./lib/candidate-language-fin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,dest,selection="language-fin",...rest]=process.argv.slice(2);assert.ok(checkout && dest && !rest.length);
const origin=finReplayLane(selection);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),output=resolve(dest);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+origin.run),job=singleAttemptJob(api,run);assert.equal(job.id,origin.job);
const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[2,2]);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const routes=[],uploads={};
for(const route of finLanguageRoutes)
{
	const suite=selection+"-"+route,lane={...origin,only: suite,tag: selection,workflow: "candidate-language-fin.yml",title: "Installed bounded callbacks on two CPythons, MRI and Rust",setup: ["Check out the verifier and boundary clients","Check out the immutable candidate","Verify author inputs and install pinned Lean and Rust"],execution: "Build both canonical routes twice and run the relocated Fin clients",uploadStep: "Retain "+route+" Fin packages and installed clients",requireSuccess: true,maxMiB: 205};
	const found=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(found.length,1);
	const a=api("artifacts/"+found[0].id);assert.equal(a.id,found[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	routes.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,root=>replayLanguageFinRoute(root,route,(commit,path)=>git("show",commit+":"+path),events,selection)));
}
const [a,b]=routes;for(const k of ["sourceTree","receipt","model"]) assert.notEqual(a[k],b[k]);
for(const k of ["sourceSet","contract","tools","vendor"]) assert.deepEqual(a[k],b[k]);
assert.equal(new Set(routes.flatMap(r=>Object.values(r.packages).map(p=>p.archive))).size,6);
clean();const data=canonicalJson({schemaVersion: 1,scope: "installed-"+selection,candidate: corpusCandidate,verifier: origin.verifier,hosted: {run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads},log: sha256(log),routes});
await writeFile(output,data,{flag: "wx"});console.log("Language Fin replay: "+sha256(data));

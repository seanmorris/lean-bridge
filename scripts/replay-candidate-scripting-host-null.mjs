/** @file Replay the two signed-in Actions downloads one at a time, without building or installing a language package. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {scriptingRoutes} from "./lib/candidate-scripting-null-author.mjs";
import {scriptingOrigin,replayScriptingNullRoute} from "./lib/candidate-scripting-null-replay.mjs";

const [checkout,output,...other]=process.argv.slice(2);assert.ok(checkout && output && !other.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+scriptingOrigin.run),job=singleAttemptJob(api,run),list=api("runs/"+run.id+"/artifacts?per_page=100");
assert.deepEqual([job.id,list.total_count,list.artifacts.length],[scriptingOrigin.job,2,2]);const log=corpusApi("jobs/"+job.id+"/logs");
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const uploads={},rows=[];
for(const route of scriptingRoutes)
{
	const tag="scripting-host-null",suite=tag+"-"+route;
	const lane={...scriptingOrigin,host: "scripting",tag,only: suite,workflow: "candidate-scripting-host-null.yml",title: "Installed HostNull on two CPythons, MRI and four Perl ABIs",requireSuccess: true,maxMiB: 240};
	lane.setup=["Check out the independent verifier","Check out the original author and downstream applications","Verify source identities and install the release tools","Verify all target Perl configurations"];
	lane.execution="Rebuild the releases and run all source-free scripting hosts";lane.uploadStep="Retain the "+route+" scripting releases and installer traces";
	const found=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+lane.verifier);assert.equal(found.length,1);
	const a=api("artifacts/"+found[0].id);assert.equal(a.id,found[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};console.log(route+": authenticate original scripting upload "+a.id);
	rows.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,root=>replayScriptingNullRoute({root,route,cwd,blob,events})));
}
const [a,b]=rows;assert.deepEqual(a.inputs,b.inputs);assert.deepEqual(a.tools,b.tools);assert.equal(a.reviewSha,b.reviewSha);assert.equal(a.runtime,b.runtime);
assert.equal(a.builds[0].semantic,b.builds[0].semantic);for(const k of ["model","tree","binding","receipt"]) assert.notEqual(a.builds[0][k],b.builds[0][k]);
assert.equal(a.packages.perl.runtime.archive,b.packages.perl.runtime.archive);assert.notEqual(a.packages.perl.component.archive,b.packages.perl.component.archive);
for(const p of ["python","ruby"]) assert.notEqual(a.packages[p].archive,b.packages[p].archive);
clean();const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads};
const bytes=canonicalJson({schemaVersion: 1,scope: "scripting-host-null",candidate,verifier: scriptingOrigin.verifier,hosted,log: sha256(log),rows});
await writeFile(resolve(output),bytes,{flag: "wx"});console.log("Authenticated scripting HostNull releases: "+sha256(bytes));

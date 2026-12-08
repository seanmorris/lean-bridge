/** @file Verify original installed portable suites without retaining multiple uploads on disk. */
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
import {nestedPortableModes,nestedPortablePaths} from "./lib/candidate-portable-nested.mjs";
import {portableNestedVerifier,qualifyNestedPortableHosts,replayNestedPortableSelection} from "./lib/candidate-portable-nested-replay.mjs";
import {portableRecursiveVerifier,qualifyPortableRecursive,replayPortableRecursiveSelection} from "./lib/candidate-portable-recursive-replay.mjs";

const [checkout,runId,jobId,dest,option,...extra]=process.argv.slice(2),recursive=option==="--recursive";
assert.ok(checkout && dest && /^\d+$/u.test(runId) && /^\d+$/u.test(jobId) && [undefined,"--recursive"].includes(option) && !extra.length);
const selections=recursive?["ordinary","reviewed"].map(route=>({route})):nestedPortableModes.flatMap(mode=>nestedPortablePaths.map(route=>({mode,route})));
const tag=recursive?"portable-recursive":"portable-nested",verifier=recursive?portableRecursiveVerifier:portableNestedVerifier;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=(sha,path)=>git("show",sha+":"+path);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run);
assert.deepEqual([run.id,job.id],[Number(runId),Number(jobId)]);
const list=api("runs/"+runId+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[selections.length,selections.length]);
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const routes=[],uploads={},setup=["Check out the verifier and boundary clients","Check out the immutable candidate","Verify author inputs and install pinned Lean and Rust",recursive?"Verify both recursive author inputs and original callable clients":"Validate four distinct author inputs and the nested-record clients","Select pinned downstream tools"];
for(const {route,mode} of selections)
{
	const selection=recursive?route:route+"-"+mode,suite=tag+"-"+selection;
	const lane={
		only: suite
		, tag
		, host: "portable"
		, workflow: "candidate-"+tag+".yml"
		, title: recursive?"Installed recursive trees and nested aliases on two CPythons, MRI and Rust":"Installed nested records on two CPythons, MRI and Rust"
		, setup
		, execution: recursive?"Require both installed author routes":"Require all nested package selections and hosts"
		, uploadStep: "Retain "+selection+(recursive?" exact releases and installed results":" archives and portable callers")
		, verifier
		, run: run.id
		, job: job.id
		, maxMiB: 205
	};
	const chosen=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(chosen.length,1);
	const a=api("artifacts/"+chosen[0].id);assert.deepEqual([a.id,a.digest],[chosen[0].id,chosen[0].digest]);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	const buildName=recursive?"Build twice and run the "+route+" clients":"Build and call "+selection+" nested packages twice";
	const build=job.steps.filter(s=>s.name===buildName);assert.equal(build.length,1);
	assert.ok(["success","failure"].includes(build[0].conclusion));assert.ok(setup.every(n=>job.steps.find(s=>s.name===n).number<build[0].number));
	assert.ok(build[0].number<job.steps.find(s=>s.name===lane.uploadStep).number);
	uploads[selection]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const replay=recursive?replayPortableRecursiveSelection:replayNestedPortableSelection;
	routes.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,root=>replay({root,route,mode,blob,events})));
}
const qualified=(recursive?qualifyPortableRecursive:qualifyNestedPortableHosts)(routes,run.conclusion);
clean();const compact=canonicalJson({
	schemaVersion: 1
	, scope: recursive?"installed-portable-recursive":"installed-portable-nested-records"
	, candidate: corpusCandidate
	, verifier
	, hosted: {run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads}
	, log: sha256(log)
	, qualified
	, routes
});
await writeFile(resolve(dest),compact,{flag: "wx"});console.log(tag+" replay: "+sha256(compact));

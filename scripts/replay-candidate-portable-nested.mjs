/** @file Verify original installed portable suites without retaining multiple uploads on disk. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate as frozenProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {reinstallPortableCheckedRoute} from "./lib/successor-portable-checked-replay.mjs";
import {nestedPortableModes,nestedPortablePaths} from "./lib/candidate-portable-nested.mjs";
import {portableNestedVerifier,qualifyNestedPortableHosts,repairedNestedJob,repairedNestedVerifier,replayNestedPortableSelection} from "./lib/candidate-portable-nested-replay.mjs";
import {reinstallNamedNestedHosts} from "./lib/repaired-portable-nested-installs.mjs";
import {compareRepairedNestedDeliveries} from "./lib/repaired-portable-nested-observations.mjs";
import {portableRecursiveVerifier,qualifyPortableRecursive,repairedRecursiveVerifier,replayPortableRecursiveSelection} from "./lib/candidate-portable-recursive-replay.mjs";

const [checkout,runId,jobId,dest,option,...extra]=process.argv.slice(2),nestedRepair=option==="--repair-nested",repair=nestedRepair||option==="--repair-recursive",recursive=option==="--repair-recursive"||option==="--recursive";
assert.ok(checkout && dest && /^\d+$/u.test(runId) && /^\d+$/u.test(jobId) && [undefined,"--recursive","--repair-nested","--repair-recursive"].includes(option) && !extra.length);
if(nestedRepair)assert.deepEqual([Number(runId),Number(jobId)],repairedNestedJob);
const corpusCandidate=repair?workshopPackageProduct:frozenProduct;
const selections=recursive?["ordinary","reviewed"].map(route=>({route})):nestedPortableModes.flatMap(mode=>nestedPortablePaths.map(route=>({mode,route})));
const tag=recursive?"portable-recursive":"portable-nested",verifier=nestedRepair?repairedNestedVerifier:repair?repairedRecursiveVerifier:recursive?portableRecursiveVerifier:portableNestedVerifier;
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
		, tag: repair?"repaired-"+tag:tag
		, artifactProduct: corpusCandidate
		, requireSuccess: repair
		, host: "portable"
		, workflow: "candidate-"+tag+".yml"
		, title: nestedRepair?"Install repaired nested records by package name on CPython, MRI and Rust":repair?"Install repaired recursive clients by package name on CPython, MRI and Rust":recursive?"Installed recursive trees and nested aliases on two CPythons, MRI and Rust":"Installed nested records on two CPythons, MRI and Rust"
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
	if(nestedRepair)assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id,job.runner_group_name],[run.head_branch,run.repository.id,run.repository.id,"GitHub Actions"]);
	const buildName=recursive?"Build twice and run the "+route+" clients":"Build and call "+selection+" nested packages twice";
	const build=job.steps.filter(s=>s.name===buildName);assert.equal(build.length,1);
	assert.ok((repair?["success"]:["success","failure"]).includes(build[0].conclusion));assert.ok(setup.every(n=>job.steps.find(s=>s.name===n).number<build[0].number));
	assert.ok(build[0].number<job.steps.find(s=>s.name===lane.uploadStep).number);
	uploads[selection]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const replay=recursive?replayPortableRecursiveSelection:replayNestedPortableSelection;
	routes.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
		const row=await replay({root,route,mode,blob,events,repair});
		if(nestedRepair)row.local=await reinstallNamedNestedHosts({cwd,root,row});
		else if(repair)row.local=await reinstallPortableCheckedRoute({cwd,root,suite: "recursive",row});
		return row;
	}));
}
const qualified=(recursive?qualifyPortableRecursive:qualifyNestedPortableHosts)(routes,run.conclusion);
clean();const record={
	schemaVersion: 1
	, scope: repair?"reinstalled-named-repaired-"+tag:recursive?"installed-portable-recursive":"installed-portable-nested-records"
	, candidate: corpusCandidate
	, verifier
	, hosted: {run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads}
	, log: sha256(log)
	, qualified
	, routes
};
if(nestedRepair)Object.assign(record,compareRepairedNestedDeliveries(await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-nested-records.json",import.meta.url)),record));
const compact=canonicalJson(record);
await writeFile(resolve(dest),compact,{flag: "wx"});console.log(tag+" replay: "+sha256(compact));

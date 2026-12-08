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
import {portableSignatureVerifier} from "./lib/candidate-portable-specialization-replay.mjs";
import {managedSignatureVerifier} from "./lib/candidate-managed-specialization-replay.mjs";

const [checkout,runId,jobId,dest,cohort="c-family",...rest]=process.argv.slice(2);assert.ok(["c-family","portable","managed"].includes(cohort));const portable=cohort==="portable",managed=cohort==="managed",split=portable || managed;
const group=split?cohort:"native",verifier=managed?managedSignatureVerifier:portable?portableSignatureVerifier:nativeSignatureVerifier;
if(managed)assert.deepEqual([runId,jobId],["48187109215","147904979417"]);
assert.ok(checkout && dest && /^\d+$/u.test(runId) && /^\d+$/u.test(jobId) && !rest.length);
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run);
assert.deepEqual([run.id,job.id],[Number(runId),Number(jobId)]);
const list=api("runs/"+runId+"/artifacts?per_page=100");assert.equal(list.total_count,2);assert.equal(list.artifacts.length,2);
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const routes=[],uploads={};for(const route of nativeSignatureRoutes)
{
	const tag=group+"-specializations",suite=tag+"-"+route,finish="Retain "+(route==="ordinary-source"?"ordinary-source":"reviewed-IR")+" native packages and installed calls";
	const lane={
		only: suite
		, host: group
		, tag
		, workflow: "candidate-"+tag+".yml"
		, title: managed?"Installed finite Lean specializations on Java, Kotlin and C#":portable?"Installed finite Lean specializations on two CPythons, MRI and Rust":"Installed finite Lean specializations in C and C++"
		, setup: managed?["Check out the verifier and boundary clients","Check out the immutable candidate","Install pinned Lean and downstream managed tools"]:portable?["Check out the verifier and boundary clients","Check out the immutable candidate","Verify author inputs and install pinned Lean and Rust","Validate specialization author inputs and all installed client sources","Select pinned downstream tools"]:["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native compilers"]
		, execution: split?"Require both installed author routes":"Build twice per route and execute both relocated native clients"
		, uploadStep: split?"Retain "+route+" exact releases and installed results":finish
		, requireSuccess: !split
		, maxMiB: portable?205:180
		, verifier
		, run: Number(runId)
		, job: Number(jobId)
	};
	const chosen=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(chosen.length,1);
	const a=api("artifacts/"+chosen[0].id);assert.equal(a.id,chosen[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	if(split)
	{
		const build=job.steps.filter(s=>s.name==="Build twice and run the "+route+" clients");assert.equal(build.length,1);assert.ok(["success","failure"].includes(build[0].conclusion));
		assert.ok(lane.setup.every(n=>job.steps.find(s=>s.name===n).number<build[0].number));assert.ok(build[0].number<job.steps.find(s=>s.name===lane.uploadStep).number);
	}
	routes.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,root=>replayNativeSignatureRoute(root,route,p=>git("show",corpusCandidate+":"+p),events,split?p=>git("show",verifier+":"+p):null,cohort)));
}
const [a,b]=routes;for(const k of ["sourceTree","model","receipt"]) assert.notEqual(a[k],b[k]);assert.deepEqual(a.sources,b.sources);
if(managed)
{
	assert.deepEqual(a.tools,b.tools);assert.deepEqual(a.contract,b.contract);for(const k of ["maven","nuget"])assert.notEqual(a.packages[k].archive,b.packages[k].archive);
	if(run.conclusion==="success")assert.ok(routes.every(r=>!r.unavailable.length));assert.ok(Object.keys(a.rows).some(k=>Object.hasOwn(b.rows,k)));
}
else assert.equal(new Set(routes.flatMap(r=>r.archives.map(x=>x.sha256))).size,portable?6:4);
if(portable)
{
	assert.deepEqual(a.tools,b.tools);assert.deepEqual(a.rows.rust.vendor,b.rows.rust.vendor);assert.deepEqual(a.contract,b.contract);
	if(run.conclusion==="success")assert.ok(routes.every(r=>!r.unavailable.length));assert.ok(Object.keys(a.rows).some(h=>a.rows[h].runs && b.rows[h].runs));
}
clean();const receipt=canonicalJson({schemaVersion: 1,scope: "installed-"+group+"-specializations",candidate: corpusCandidate,verifier,hosted: {run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads},log: sha256(log),routes});
await writeFile(output,receipt,{flag: "wx"});console.log("native specializations replay: "+sha256(receipt));

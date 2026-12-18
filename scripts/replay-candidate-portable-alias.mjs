/** @file Authenticate the independent alias controls and join them to the original wheel, gem and crate receipts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {recursivePortableHosts} from "./lib/candidate-portable-recursive.mjs";
import {checkAliasTrace} from "./lib/candidate-portable-alias-controls.mjs";

const verifier="98802a5c8087bc0d26b1c2185d3da83e30d9db4b",tag="portable-alias",runId=48185556619,jobId=147899528085;
const [checkout,dest,...more]=process.argv.slice(2);assert.ok(checkout && dest && !more.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run);assert.deepEqual([run.id,job.id],[runId,jobId]);
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),original=await readFile(new URL("portable-recursive.json",dir)),parent=JSON.parse(original),ledger=JSON.parse(await readFile(new URL("ledger.json",dir)));
assert.equal(sha256(original),ledger.portableRecursive.sha256);assert.equal(original.toString(),canonicalJson(parent));assert.equal(parent.candidate,corpusCandidate);
assert.deepEqual([parent.hosted.run,parent.hosted.job,parent.hosted.attempt,parent.hosted.conclusion],[48183459269,147892225748,1,"success"]);
const list=api("runs/"+runId+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[2,2]);
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const once=s=>assert.equal(events.filter(v=>v===s).length,1,s),routes=[],uploads={},hosts=Object.keys(recursivePortableHosts);
const controls=Object.fromEntries(Object.entries(recursivePortableHosts).map(([h,[ext]])=>[h,sha256(git("show",verifier+":scripts/fixtures/candidate-portable-alias/controls."+ext))]));
for(const route of ["ordinary","reviewed"])
{
	const suite=tag+"-"+route,setup=["Check out the verifier and boundary clients","Check out the immutable candidate","Install verifier dependencies and the downstream Rust compiler","Validate both original package receipts and public clients","Select pinned downstream tools"];
	const lane={
		only: suite
		, tag
		, host: "portable"
		, workflow: "candidate-portable-alias.yml"
		, title: "Reject malformed optional aliases from installed wheels, gems and crates"
		, setup
		, execution: "Require both downstream alias control routes"
		, uploadStep: "Retain "+route+" installed alias observations"
		, verifier
		, run: runId
		, job: jobId
		, maxMiB: 2
	};
	const chosen=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+verifier);assert.equal(chosen.length,1);const a=api("artifacts/"+chosen[0].id);
	assert.deepEqual([a.id,a.digest],[chosen[0].id,chosen[0].digest]);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	const step=job.steps.filter(s=>s.name==="Install "+route+" archives and exercise alias refusals");assert.equal(step.length,1);
	assert.ok(["success","failure"].includes(step[0].conclusion));assert.ok(setup.every(s=>job.steps.find(v=>v.name===s).number<step[0].number));assert.ok(step[0].number<job.steps.find(v=>v.name===lane.uploadStep).number);
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};const from=parent.routes.find(r=>r.route===route);
	routes.push(await withBoundedCandidateArchive(a,null,2,async root=>{
		assert.deepEqual(await readdir(root),["controls.json"]);const raw=await readFile(join(root,"controls.json")),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
		assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.route,r.parent,r.originalUpload,r.archiveSet,r.contract,r.tools],[1,corpusCandidate,verifier,route,sha256(original),parent.hosted.uploads[route],from.receipt,from.contract,from.tools]);
		once(route+" portable alias report "+sha256(raw));assert.deepEqual(r.unavailable,hosts.filter(h=>!Object.hasOwn(r.runs,h)));assert.deepEqual(Object.keys(r.runs).sort(),hosts.filter(h=>!r.unavailable.includes(h)));
		for(const h of Object.keys(r.runs))
		{
			const row=from.rows[h],traces=h==="python"?r.runs[h]:[r.runs[h]];
			if(h==="python")assert.deepEqual(traces.map(t=>[t.version,t.inner,t.requires,t.dependency,t.resolvedOffline]),row.runs.map(t=>[t.version,row.inner,t.requires,t.dependency,true]));
			for(const t of traces)checkAliasTrace(h,t,row,controls[h]);once(route+" "+h+" alias controls "+sha256(canonicalJson(r.runs[h])));
		}
		return {route,archiveSet: from.receipt,originalUpload: r.originalUpload,comparison: sha256(raw),runs: r.runs,unavailable: r.unavailable};
	}));
}
const qualified=hosts.filter(h=>routes.every(r=>Object.hasOwn(r.runs,h)));if(run.conclusion==="success")assert.deepEqual(qualified,hosts);assert.ok(qualified.length);
clean();const compact=canonicalJson({schemaVersion: 1,scope: "installed-portable-nested-alias",candidate: corpusCandidate,verifier,parent: sha256(original),controls,hosted: {run: runId,job: jobId,attempt: 1,conclusion: job.conclusion,uploads},log: sha256(log),qualified,routes});
await writeFile(resolve(dest),compact,{flag: "wx"});console.log("portable alias replay: "+sha256(compact));

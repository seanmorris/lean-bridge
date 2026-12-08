/** @file Authenticate the original hosted direct Fin signature job before replaying its packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkDependentOrigin,dependentVerifier} from "./lib/candidate-dependent-origin.mjs";
import {replayDependentPackages} from "./lib/candidate-dependent-replay.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,id,dest,zip,...extra]=process.argv.slice(2);assert.ok(checkout && dest && /^[1-9]\d*$/u.test(id) && !extra.length);
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd}).toString().trim();
const clean=()=>{assert.equal(git("rev-parse","HEAD"),candidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+id);assert.equal(run.id,Number(id));assert.equal(run.status,"completed","Wait for terminal hosted evidence");
// The attempt-scoped API returns the job *with* all steps. Do not replace its terminal
// snapshot with a separately cached job response from before the upload completed.
const jobs=api("runs/"+id+"/attempts/1/jobs?per_page=1");assert.equal(jobs.total_count,1);assert.equal(jobs.jobs.length,1);
const [job]=jobs.jobs;
const list=api("runs/"+id+"/artifacts?per_page=100");assert.equal(list.total_count,1);assert.equal(list.artifacts.length,1);
const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);checkDependentOrigin(run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
for(const exact of ["SHA256 digest of uploaded artifact is "+a.digest.slice(7),"Artifact "+a.name+" has been successfully uploaded! Final size is "+a.size_in_bytes+" bytes. Artifact ID is "+a.id])
	assert.equal(events.filter(s=>s===exact).length,1,exact);
await withBoundedCandidateArchive(a,zip,100,async root=>{
	const raw=await readFile(join(root,"comparison.json")),comparison=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(comparison));
	const logged=events.filter(s=>/^[a-f0-9]{64} {2}\/.+\/direct-dependent\/comparison\.json$/u.test(s));
	assert.equal(logged.length,1);assert.equal(logged[0].slice(0,64),sha256(raw));
	const replay=await replayDependentPackages(root,cwd,comparison);clean();
	const hosted={run: run.id,job: job.id,attempt: run.run_attempt,conclusion: job.conclusion,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
	const receipt=canonicalJson({schemaVersion: 1,scope: "installed-npm-direct-dependent",candidate,verifier: dependentVerifier,hosted,log: sha256(log),comparison: sha256(raw),...replay});
	await writeFile(output,receipt,{flag: "wx"});console.log("direct-dependent replay: "+sha256(receipt));
});

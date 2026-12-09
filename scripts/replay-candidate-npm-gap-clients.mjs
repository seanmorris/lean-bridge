/** @file Authenticate one terminal installed consumer upload and independently repeat JS and emitted TS. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {gapClientFiles} from "./lib/candidate-npm-gap-clients.mjs";
import {gapClientVerifier as verifier,checkGapReceipt} from "./lib/candidate-npm-gap-receipt.mjs";

const [checkout,module,runArg,jobArg,dest,...extra]=process.argv.slice(2);
assert.ok(checkout && ["Pulls","Gauge","Workshop"].includes(module) && /^\d+$/u.test(runArg) && /^\d+$/u.test(jobArg) && dest && !extra.length);
const cwd=fileURLToPath(new URL("../",import.meta.url)),candidate=await realpath(checkout),out=resolve(dest);
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runArg),job=singleAttemptJob(api,run),repo="seanmorris/lean-bridge";
const branch=s=>"ci/vo1224-npm-"+s+"-gap-clients/"+verifier;assert.ok([branch("all"),branch(module==="Workshop"?"async":"sync")].includes(run.head_branch));
assert.deepEqual([run.id,run.repository.full_name,run.head_repository.full_name,run.head_sha,run.event,run.path],[Number(runArg),repo,repo,verifier,"create",".github/workflows/candidate-npm-gap-clients.yml"]);
assert.deepEqual([job.id,job.head_sha,job.name,job.conclusion],[Number(jobArg),verifier,"Install exact releases in JS, strict TypeScript, a page, React and a worker",run.conclusion]);
assert.ok(job.labels.includes("ubuntu-24.04"));
const steps={Pulls: "Execute Pulls iterators in five installed profiles",Gauge: "Execute Gauge host fields in five installed profiles",Workshop: "Execute Workshop async cursors in five installed profiles"},uploadStep=m=>"Upload the "+m+" observations",status=k=>job.steps.filter(s=>s.name===k).map(s=>s.conclusion);
for(const k of ["Install pinned downstream tooling and all three browser engines",steps[module],uploadStep(module)]) assert.deepEqual(status(k),["success"]);
if(job.conclusion!=="success")
{assert.equal(job.conclusion,"failure");assert.ok(Object.keys(steps).some(k=>k!==module && [steps[k],uploadStep(k)].some(s=>status(s).includes("failure"))));}
const name="installed-npm-"+module+"-"+corpusCandidate+"-"+verifier,list=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(list.total_count,list.artifacts.length);
const selected=list.artifacts.filter(x=>x.name===name);assert.equal(selected.length,1);
const a=api("artifacts/"+selected[0].id);assert.deepEqual([a.name,a.id,a.digest,a.size_in_bytes,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[name,selected[0].id,selected[0].digest,selected[0].size_in_bytes,run.id,verifier,false]);
assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
const once=s=>assert.equal(events.filter(x=>x===s).length,1,s);
const report=await withBoundedCandidateArchive(a,null,1,async root=>{
	assert.deepEqual(await readdir(root),[module+".json"]);const bytes=await readFile(join(root,module+".json")),r=JSON.parse(bytes);assert.equal(canonicalJson(r),bytes.toString());
	once(module+" installed receipt "+sha256(bytes));for(const row of r.rows) once(module+" "+row.route+" installed clients "+sha256(canonicalJson(row)));return r;
});
for(const [name,p] of Object.entries(gapClientFiles(module)))
{
	const updated=p.startsWith("tests/fixtures/candidate-npm-gap-clients/"),b=execFileSync("git",["show",(updated?verifier:corpusCandidate)+":"+p],{cwd});
	assert.deepEqual(await readFile(join(updated?cwd:candidate,p)),b);for(const r of report.rows) assert.equal(sha256(b),r.sources[name]);
}
const scratch=await mkdtemp(join(tmpdir(),"lb-npm-gap-replay-"));let local;
try
{
	const path=join(scratch,"local.json");execFileSync(process.execPath,[join(cwd,"scripts/run-candidate-npm-gap-clients.mjs"),candidate,module,path,"--node-only"],{cwd,timeout: 480000});
	const raw=await readFile(path);local=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(local));
}
finally
{await rm(scratch,{recursive: true});}
checkGapReceipt(module,report,local);assert.notEqual(a.id,report.original.upload);assert.notEqual(a.digest,report.original.digest);
const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}};
const bytes=canonicalJson({schemaVersion: 1,scope: "replayed-npm-gap",module,hosted,log: sha256(log),report,local});
await writeFile(out,bytes,{flag: "wx"});console.log(module+" independent installed replay "+sha256(bytes));

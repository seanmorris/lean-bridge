/** @file Authenticate the downstream-only job, rerun its JS/TS clients, and preserve the paired receipts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {deliveryOrigin as origin,deliveryUpload,deliveryHostedReport,deliveryName as suite,deliverySources,checkWorkshopDelivery} from "./lib/candidate-workshop-delivery-receipt.mjs";
const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout && dest && !rest.length);
const cwd=fileURLToPath(new URL("../",import.meta.url)),candidate=await realpath(checkout),output=resolve(dest);
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+origin.run),job=singleAttemptJob(api,run);assert.equal(job.id,origin.job);
const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length,list.artifacts[0].id],[1,1,deliveryUpload.id]);
const a=api("artifacts/"+deliveryUpload.id);assert.deepEqual([a.id,a.size_in_bytes,a.digest],[deliveryUpload.id,deliveryUpload.bytes,deliveryUpload.digest]);
const lane={...origin,only: suite,tag: suite,workflow: "candidate-workshop-delivery.yml",title: "Settle installed Workshop tasks in five downstream hosts",setup: ["Check out the downstream verifier and callers","Check out the pinned consumer installation helpers","Install the pinned clients and browser engines"],execution: "Verify the original archives and execute the relocated clients",uploadStep: "Retain the client observations and original archive identities",requireSuccess: true,maxMiB: 2};
checkInstalledSuiteOrigin(lane,suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);const once=s=>assert.equal(events.filter(x=>x===s).length,1,s);
const report=await withBoundedCandidateArchive(a,null,2,async root=>{
	assert.deepEqual(await readdir(root),["delivery.json"]);const b=await readFile(join(root,"delivery.json"));assert.equal(sha256(b),deliveryHostedReport);
	once("Workshop task delivery: "+sha256(b));const r=JSON.parse(b);assert.equal(canonicalJson(r),b.toString());
	for(const {route,sourceTree,component,runtime,receipt,...observed} of r.rows)
	{assert.ok(sourceTree && component && runtime && receipt);once(route+" ran installed Workshop delivery "+sha256(canonicalJson(observed)));}
	return r;
});
for(const [f,expected] of Object.entries(deliverySources))
{
	const p="tests/fixtures/candidate-workshop-delivery/"+f,blob=execFileSync("git",["show",origin.verifier+":"+p],{cwd});
	assert.equal(sha256(blob),expected);assert.deepEqual(await readFile(join(cwd,p)),blob);
}
const scratch=await mkdtemp(join(tmpdir(),"lb-delivery-replay-"));let local;
try
{
	const path=join(scratch,"node.json");execFileSync(process.execPath,[join(cwd,"scripts/run-candidate-workshop-delivery.mjs"),candidate,path,"--node-only"],{cwd,timeout: 360000});
	const raw=await readFile(path);local=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(local));
}
finally
{await rm(scratch,{recursive: true});}
const parent=JSON.parse(await readFile(join(cwd,"docs/evidence/candidate-226b7fe8/npm-workshop-objects.json")));checkWorkshopDelivery(report,parent,local);
const compact=canonicalJson({schemaVersion: 1,scope: "replayed-workshop-task-delivery",hosted: {run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: deliveryUpload},log: sha256(log),report,local});
await writeFile(output,compact,{flag: "wx"});console.log("Independent Workshop task replay: "+sha256(compact));

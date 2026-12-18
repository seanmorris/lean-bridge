/** @file Authenticate field observations in the terminal hosted upload, then reinstall and replay both author routes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fieldFiles,fieldOrigin as origin,fieldSuite as suite,checkTicketFieldReceipt} from "./lib/candidate-ticket-field-receipt.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout && dest && !rest.length);
const cwd=fileURLToPath(new URL("../",import.meta.url)),candidate=await realpath(checkout),output=resolve(dest);
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+origin.run),job=singleAttemptJob(api,run);
const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
const a=api("artifacts/"+list.artifacts[0].id);assert.deepEqual([a.id,a.digest,a.size_in_bytes],[list.artifacts[0].id,list.artifacts[0].digest,list.artifacts[0].size_in_bytes]);
const lane={...origin,only: suite,tag: suite,workflow: "candidate-npm-ticket-field.yml",title: "Installed resource fields in Node JS, TypeScript, React, page and worker",setup: ["Check out the downstream verifier and callers","Check out the pinned consumer installation helpers","Install the pinned clients and browser engines"],execution: "Verify the original archives and execute the relocated clients",uploadStep: "Retain the client observations and original archive identities",requireSuccess: true,maxMiB: 1};
checkInstalledSuiteOrigin(lane,suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);const once=s=>assert.equal(events.filter(x=>x===s).length,1,s);
const report=await withBoundedCandidateArchive(a,null,1,async root=>{
	assert.deepEqual(await readdir(root),["ticket-field.json"]);const raw=await readFile(join(root,"ticket-field.json")),r=JSON.parse(raw);
	assert.equal(canonicalJson(r),raw.toString());once("Ticket field receipt "+sha256(raw));
	for(const row of r.rows) once(row.route+" installed Ticket field "+sha256(canonicalJson(row)));return r;
});
for(const [name,file] of Object.entries(fieldFiles))
{
	const revised=file.startsWith("candidate-ticket-field/"),path="tests/fixtures/"+file;
	const blob=execFileSync("git",["show",(revised?origin.verifier:corpusCandidate)+":"+path],{cwd});
	assert.equal(sha256(blob),report.sources[name]);assert.deepEqual(await readFile(join(revised?cwd:candidate,path)),blob);
}
const scratch=await mkdtemp(join(tmpdir(),"lb-ticket-field-replay-"));let local;
try
{
	const path=join(scratch,"node.json");execFileSync(process.execPath,[join(cwd,"scripts/run-candidate-ticket-field.mjs"),candidate,path,"--node-only"],{cwd,timeout: 360000});
	const raw=await readFile(path);local=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(local));
}
finally
{await rm(scratch,{recursive: true});}
const parent=JSON.parse(await readFile(join(cwd,"docs/evidence/candidate-226b7fe8/npm-ticket.json")));checkTicketFieldReceipt(report,parent,local);
const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}};
const compact=canonicalJson({schemaVersion: 1,scope: "replayed-npm-ticket-field",hosted,log: sha256(log),report,local});
await writeFile(output,compact,{flag: "wx"});console.log("Independent installed Ticket field replay: "+sha256(compact));

/** @file Authenticate the successful replay upload separately from its failing final relocation verdict. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {checkSystemsConsumer,systemsConsumer,systemsInspection} from "./lib/candidate-systems-null-cells.mjs";

const [inspected,destination,...extra]=process.argv.slice(2);assert.ok(inspected && destination && !extra.length);
const suite="systems-null-replay",execution="Run the eight original packages before and after relocation",uploadStep="Retain the four language outcomes on both author routes",verdict="Require every moved program to run without a loader override";
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+systemsConsumer.run),job=singleAttemptJob(api,run),list=api("runs/"+run.id+"/artifacts?per_page=100");
assert.deepEqual([job.id,job.conclusion,list.total_count,list.artifacts.length],[systemsConsumer.job,"failure",1,1]);
const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);
const lane={...systemsConsumer,host: "systems",tag: suite,only: suite,title: "Install the four systems releases without Lean",workflow: "candidate-systems-null-replay.yml",setup: ["Check out the independent release verifier","Check out the exact application callers","Install only the downstream tools",execution],execution: verdict,uploadStep,maxMiB: 1};
checkInstalledSuiteOrigin(lane,suite,run,job,a);
assert.deepEqual(job.steps.filter(s=>s.conclusion==="failure").map(s=>s.name),[verdict]);
const nums=[execution,uploadStep,verdict].map(n=>job.steps.find(s=>s.name===n).number);assert.ok(nums[0]<nums[1] && nums[1]<nums[2]);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);const local=await readFile(resolve(inspected));assert.equal(sha256(local),systemsInspection);
const report=await withBoundedCandidateArchive(a,null,1,async root=>{
	assert.deepEqual(await readdir(root),["systems.json"]);const raw=await readFile(join(root,"systems.json")),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(local.toString(),canonicalJson(checkSystemsConsumer(r)));
	const expected=r.rows.flatMap(row=>[row.route+": authenticate original systems upload "+r.hosted.uploads[row.route].id,...["c","cpp","rust","wit-wasi"].map(p=>p+" after relocation without a loader override: "+row.local[p].unaided.code)]);
	expected.push("Systems nullable release receipt: "+sha256(raw));
	assert.deepEqual(events.filter(e=>/^(ordinary|reviewed): authenticate original systems upload |^(c|cpp|rust|wit-wasi) after relocation without a loader override: |^Systems nullable release receipt: /u.test(e)),expected);
	return r;
});
const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const bytes=canonicalJson({schemaVersion: 1,candidate,scope: "replayed-systems-host-null",verifier: systemsConsumer.verifier,hosted,log: sha256(log),report});
await writeFile(resolve(destination),bytes,{flag: "wx"});console.log("Authenticated installed systems outcomes: "+sha256(bytes));

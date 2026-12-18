/** @file Verify the downstream application's own hosted output separately from the publisher. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {clrWorkerArchive} from "./lib/candidate-clr-worker-archive.mjs";
import {clrDeliveryLane,repairedClrDeliveryVerifier} from "./lib/candidate-clr-delivery-observations.mjs";
import {compareClrWorkerConsumers} from "./lib/repaired-clr-worker-inventory.mjs";
import {repairedClrWorkerReceipt} from "./lib/repaired-clr-worker-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [runId,jobId,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length&&[runId,jobId].every(s=>/^[1-9]\d*$/u.test(s)&&Number.isSafeInteger(Number(s))));
const lane={...clrDeliveryLane,tag: "repaired-clr-worker-delivery",artifactProduct: workshopPackageProduct,verifier: repairedClrDeliveryVerifier,run: Number(runId),job: Number(jobId)};
const get=p=>JSON.parse(corpusApi(p)),run=get("runs/"+lane.run),job=singleAttemptJob(get,run);
assert.equal(job.runner_group_name,"GitHub Actions");const list=get("runs/"+lane.run+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
const a=get("artifacts/"+list.artifacts[0].id),log=corpusApi("jobs/"+lane.job+"/logs");
const events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
checkInstalledSuiteOrigin(lane,lane.only,run,job,a);checkUploadEvent(events,a);
const report=await withBoundedCandidateArchive(a,null,2,async root=>{
	assert.deepEqual(await readdir(root),["clr-delivery.json"]);const raw=await readFile(join(root,"clr-delivery.json")),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));return r;
});
const bytes=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url));
const records={
	oldBuilds: await bytes("candidate-226b7fe8/clr-workers.json")
	, oldDelivery: await bytes("candidate-226b7fe8/clr-worker-delivery.json")
	, oldCursor: await bytes("candidate-226b7fe8/clr-async-iterator.json")
	, newBuilds: await bytes("package-repair-f3376a0/clr-worker-builds.json")};
assert.equal(sha256(records.newBuilds),repairedClrWorkerReceipt);const builds=JSON.parse(records.newBuilds),packageHashes={};
for(const r of ["ordinary","peer","reviewed"])
{
	const pin=builds.hosted.uploads["first-"+r],meta=get("artifacts/"+pin.upload);
	assert.deepEqual([meta.id,meta.digest,meta.size_in_bytes,meta.expired,meta.workflow_run.id,meta.workflow_run.head_sha],
		[pin.upload,pin.digest,pin.bytes,false,builds.hosted.run,builds.verifier]);
	await withBoundedCandidateArchive(meta,null,220,async root=>{
		const p=await clrWorkerArchive(root,r);assert.deepEqual(p,builds.passes.first.packs[r]);
		const raw=await readFile(join(root,p.archive.path));assert.equal(sha256(raw),p.archive.sha256);
		packageHashes[r]=createHash("sha512").update(raw).digest("base64");
	});
}
const verified=compareClrWorkerConsumers(records,report,packageHashes,new Set());
assert.deepEqual(events.filter(e=>/^(?:(?:first|second)\/(?:ordinary|reviewed)(?:: restore the exact| verified standalone CLR delivery )|Verified installed CLR delivery )/u.test(e)),verified.events);
const raw=canonicalJson({
	scope: "independent-repaired-clr-delivery"
	, report
	, packageHashes
	, positions: verified.ids
	, producer: repairedClrWorkerReceipt
	, comparison: sha256(canonicalJson(report))
	, log: sha256(log)
	, hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
await writeFile(out,raw,{flag: "wx"});console.log("Verified independently installed CLR worker cases:",verified.ids.length,sha256(raw));

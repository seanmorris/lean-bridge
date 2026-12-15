/** @file Accept only a complete packet suite: its own two builds, comparison and authenticated upload. */
import assert from "node:assert/strict";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";

const primary={run: 48306895716,job: 148313525601,verifier: "4a90e0f50e4363d2608dc377ab3532b58f87331e",tag: "ci/vo1224-zend-packets/",attempted: ["aliases","variants"]};
const variantRetry={run: 48309775409,job: 148323541342,verifier: "023f66e25eaff0ea5351cd1b9cf3bf1bb7215836",tag: "ci/vo1224-zend-packets-variants/",attempted: ["variants"]};
const repo="seanmorris/lean-bridge";
const ids=["aliases","variants"],signatureIds=["defaults","dependent","specializations"];
const runStep=id=>"Install both "+id+" packet builds in Node and Chromium";
const uploadStep=id=>"Retain "+id+" packet releases and original installed callers";
/**
 * Select the original PHP-Wasm Packet producer.
 *
 * @param id - Identifier of the selected test suite.
 */
export const zendPacketProducerFor=id=>{assert.ok(ids.includes(id));return id==="aliases"?primary:variantRetry;};
/**
 * Identify the upload for a Packet suite and producer.
 *
 * @param id - Identifier of the selected test suite.
 * @param producer - Verified producer receipt.
 */
export const zendPacketUpload=(id,producer=zendPacketProducerFor(id))=>{assert.ok(ids.includes(id));return "zend-packet-"+id+"-"+producer.verifier;};
/**
 * Recover the build events for one Packet suite.
 *
 * @param events - Ordered events from the hosted job.
 * @param id - Identifier of the selected test suite.
 */
export function packetBuildEvents(events,id)
{
	assert.ok(ids.includes(id));const label="##[group]Run bash ../verifier/scripts/run-candidate-zend-signature-ci.sh "+id;
	assert.equal(events.filter(l=>l===label).length,1);
	const tail=events.slice(events.indexOf(label)+1),end=tail.findIndex(l=>l.startsWith("##[group]Run "));
	assert.ok(end>0);assert.equal(tail[end],"##[group]Run actions/upload-artifact@v7");
	return tail.slice(0,end);
}
/**
 * Bind the Packet upload to its successful job and log.
 *
 * @param id - Identifier of the selected test suite.
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 * @param listing - List of uploads returned by the workflow.
 * @param a - Archive metadata for the selected upload.
 * @param events - Ordered events from the hosted job.
 */
export function checkZendPacketOrigin(id,run,job,listing,a,events)
{
	const p=zendPacketProducerFor(id),{verifier}=p;
	assert.deepEqual([run.id,job.id,job.run_id,run.head_sha,job.head_sha],[p.run,p.job,run.id,verifier,verifier]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.event,run.path,run.head_branch],[repo,repo,"create",".github/workflows/candidate-zend-signatures.yml",p.tag+verifier]);
	assert.deepEqual([run.status,job.status,run.run_attempt,job.run_attempt],["completed","completed",1,1]);
	assert.equal(job.name,"Install wasm32 PHP signature releases in Node and Chromium");assert.ok(job.labels.includes("ubuntu-24.04"));
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	const outcome=n=>{const rows=job.steps.filter(s=>s.name===n);assert.equal(rows.length,1,n);assert.equal(rows[0].status,"completed",n);return rows[0].conclusion;};
	for(const n of ["Check out verifier","Check out the immutable candidate","Check frozen signature inputs and install build prerequisites","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available","Verify that the shared PHP-Wasm runtime is ready"])assert.equal(outcome(n),"success",n);
	const cold=outcome("Check out the exact Lean runtime sources for a cold build");assert.ok(["success","skipped"].includes(cold));assert.equal(outcome("Build the pinned shared wasm32 runtime when not restored"),cold);
	for(const s of signatureIds)
	{
		assert.equal(outcome("Run both clean "+s+" builds in Node and Chromium"),"skipped");
		for(const route of ["ordinary-source","reviewed-ir"])assert.equal(outcome("Retain "+s+" "+route+" releases and both original installations"),"skipped");
	}
	const successful=[],failed=[];
	for(const s of ids)
	{
		const state=outcome(runStep(s));
		if(!p.attempted.includes(s))
		{assert.equal(state,"skipped");assert.equal(outcome(uploadStep(s)),"skipped");continue;}
		assert.ok(["success","failure"].includes(state));(state==="success"?successful:failed).push(s);
		assert.equal(outcome(uploadStep(s)),state==="success"?"success":"skipped");
	}
	assert.deepEqual(job.steps.filter(s=>s.conclusion==="failure").map(s=>s.name),failed.map(runStep));
	assert.deepEqual([job.conclusion,run.conclusion],Array(2).fill(failed.length?"failure":"success"));
	assert.ok(successful.includes(id));assert.equal(listing.total_count,successful.length);
	assert.deepEqual(listing.artifacts.map(x=>x.name).sort(),successful.map(s=>zendPacketUpload(s,p)).sort());
	const entry=listing.artifacts.find(x=>x.name===zendPacketUpload(id));
	assert.deepEqual([a.name,a.id,a.digest,a.size_in_bytes,a.expired,a.workflow_run.id,a.workflow_run.head_sha],[entry.name,entry.id,entry.digest,entry.size_in_bytes,false,run.id,verifier]);
	assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=240*2**20);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
	checkUploadEvent(events,a);return packetBuildEvents(events,id);
}

/** @file Authenticate the actual original and repaired complete owned Ticket compiler uploads. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./candidate-actions-upload.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {checkTicketUpload,ticketLane} from "./candidate-zend-ticket-origin.mjs";
import {zendTicketHistory} from "./candidate-zend-ticket-inputs.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";

export const stockTicketRoutes=["ordinary","reviewed"];
export const stockTicketReference="07d5d44f6ea7d81d8ed9903abaf6f48b0c23ef95d873098787db83128c698c00";
export const repairedTicketProducer={verifier: "a35f97a81f21c268a0cf177626a68eef02e4eb04",run: 49442946479,job: 152196753850};
export const repairedTicketSpec={
	verifier: repairedTicketProducer.verifier
	, groups: stockTicketRoutes
	, workflow: "repaired-zend-ticket.yml"
	, tag: "ci/vo1224-repaired-zend-ticket/"
	, title: "Build complete owned Ticket wasm32 authors twice"
	, batches: {ticket: {start: "clean PHP-Wasm ticket compiler build",finish: "Verified four PHP-Wasm ticket cold builds: "}}
	, steps: [
		"Check out the verifier", "Check out the immutable candidate"
		, "Verify immutable owned Ticket inputs and prepare pinned Lean"
		, "Prepare the locked PHP-Wasm compiler SDK"
		, "Restore only the authenticated matching shared runtime"
		, "Capture four complete uncached owned Ticket builds"
		, "Retain complete owned Ticket ordinary source packages and captures"
		, "Retain complete owned Ticket reviewed IR packages and captures"
	]
	, uploads: Object.fromEntries(stockTicketRoutes.map(r=>[r,["zend-ticket-builds-"+r+"-"+product+"-",128]]))
};
/**
 * Never accept a running job, later attempt, unrelated runtime or reconstructed historical log.
 *
 * @param repaired - Select the repaired compiler or the independently accepted original producer.
 */
export function fetchStockTicketOrigin(repaired)
{
	if(repaired)return fetchCandidateTrialOrigin(repairedTicketSpec,repairedTicketProducer);
	const lane=ticketLane,history=zendTicketHistory(),api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),list=api("runs/"+lane.run+"/artifacts?per_page=100"),a=api("artifacts/"+history.origin.upload),log=corpusApi("jobs/"+lane.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));assert.equal(job.id,lane.job);checkTicketUpload(run,job,list,a,events);assert.deepEqual({run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},history.origin);return {hosted: {verifier: lane.verifier,run: lane.run,job: lane.job,attempt: 1},log: sha256(log),comparison: {ticket: history.summary},builds: {},uploads: {receipt: a}};
}

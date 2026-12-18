/** @file Authenticate the actual original and repaired complete recursive Envelope compiler uploads. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./candidate-actions-upload.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {checkEnvelopeUpload,envelopeLane} from "./candidate-zend-envelope-origin.mjs";
import {zendEnvelopeHistory} from "./candidate-zend-envelope-inputs.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";

export const stockEnvelopeRoutes=["ordinary-source","reviewed-ir"];
export const stockEnvelopeReference="62ce1979830ae5c22a96d00dc68c90ce1537e5175dcfc1bfb0abe8f34f029e4d";
export const repairedEnvelopeProducer={verifier: "6f1d5b17303798544479e26707367f700a7327bb",run: 49428695658,job: 152147818470};
export const repairedEnvelopeSpec={
	verifier: repairedEnvelopeProducer.verifier
	, groups: stockEnvelopeRoutes
	, workflow: "repaired-zend-envelope.yml"
	, tag: "ci/vo1224-repaired-zend-envelope/"
	, title: "Build complete recursive Envelope wasm32 authors twice"
	, batches: {envelope: {start: "clean PHP-Wasm envelope compiler build",finish: "Verified four PHP-Wasm envelope cold builds: "}}
	, steps: [
		"Check out the verifier", "Check out the immutable candidate"
		, "Verify immutable recursive Envelope inputs and prepare pinned Lean"
		, "Prepare the locked PHP-Wasm compiler SDK"
		, "Restore only the authenticated matching shared runtime"
		, "Capture four complete uncached recursive Envelope builds"
		, "Retain complete recursive Envelope ordinary source packages and captures"
		, "Retain complete recursive Envelope reviewed IR packages and captures"
	]
	, uploads: Object.fromEntries(stockEnvelopeRoutes.map(r=>[r,["zend-envelope-builds-"+r+"-"+product+"-",128]]))
};
/**
 * Never accept a running job, later attempt, unrelated runtime or reconstructed historical log.
 *
 * @param repaired - Select the repaired compiler or the independently accepted original producer.
 */
export function fetchStockEnvelopeOrigin(repaired)
{
	if(repaired)return fetchCandidateTrialOrigin(repairedEnvelopeSpec,repairedEnvelopeProducer);
	const lane=envelopeLane,history=zendEnvelopeHistory(),api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),list=api("runs/"+lane.run+"/artifacts?per_page=100"),a=api("artifacts/"+history.origin.upload),log=corpusApi("jobs/"+lane.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));assert.equal(job.id,lane.job);checkEnvelopeUpload(run,job,list,a,events);assert.deepEqual({run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},history.origin);return {hosted: {verifier: lane.verifier,run: lane.run,job: lane.job,attempt: 1},log: sha256(log),comparison: {envelope: history.summary},builds: {},uploads: {receipt: a}};
}

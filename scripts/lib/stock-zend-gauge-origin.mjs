/** @file Authenticate the exact original and repaired standalone Gauge compiler producers independently of installed acceptance. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./candidate-actions-upload.mjs";
import {gaugeUpload,gaugeLane} from "./candidate-zend-gauge-origin.mjs";
import {zendGaugeHistory,zendGaugeAuthors} from "./candidate-zend-gauge-inputs.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedGaugeProducer={verifier: "2bde6642ea6449df1620ed850fd7f6dedbf59c0b",run: 49436185164,job: 152173639559};
export const repairedGaugeSpec={
	verifier: repairedGaugeProducer.verifier
	, groups: zendGaugeAuthors
	, workflow: "repaired-zend-gauge.yml"
	, tag: "ci/vo1224-repaired-zend-gauge/"
	, title: "Build standalone Workshop Gauge and Sidekick twice"
	, batches: {gauge: {start: "clean standalone PHP-Wasm Gauge compiler build",finish: "Verified six standalone PHP-Wasm Gauge cold builds: "}}
	, steps: [
		"Check out the exact verifier and frozen original Gauge inputs"
		, "Check out the immutable repaired compiler"
		, "Verify all original authors without compiling and prepare pinned tools"
		, "Build the pinned standalone browser runtime once"
		, "Capture six complete cache-disabled Gauge and peer builds"
		, "Retain complete original peer packages and captures"
		, "Retain complete ordinary Workshop Gauge packages and captures"
		, "Retain complete reviewed Workshop Gauge packages and captures"
	]
	, uploads: Object.fromEntries(zendGaugeAuthors.map(r=>[r,["zend-gauge-builds-"+r+"-"+workshopPackageProduct+"-",128]]))
};
/**
 * Require genuine original terminal first-attempt provenance, not the copied-profile producer or a reconstructed successful-looking transcript.
 *
 * @param repaired - Select the original accepted producer or new repaired compiler.
 */
export function fetchStockGaugeOrigin(repaired)
{
	if(repaired)return fetchCandidateTrialOrigin(repairedGaugeSpec,repairedGaugeProducer);
	const history=zendGaugeHistory(),lane=gaugeLane,api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),list=api("runs/"+lane.run+"/artifacts?per_page=100"),a=api("artifacts/"+history.origin.upload),log=corpusApi("jobs/"+lane.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));gaugeUpload(run,job,list,a,events);assert.deepEqual({run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},history.origin);return {hosted: {verifier: lane.verifier,run: lane.run,job: lane.job,attempt: 1},log: sha256(log),builds: {},comparison: {gauge: history.comparison},uploads: {receipt: a}};
}

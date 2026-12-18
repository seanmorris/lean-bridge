/** @file Accept one original Gauge job, artifact and upload announcement. */
import assert from "node:assert/strict";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";

const label="Build both relocated pairs and exercise their public imports";
export const gaugeLane={
	only: "zend-gauge"
	, tag: "zend-gauge"
	, artifactPrefix: ""
	, verifier: "d73677308cebc8dc63cf8b99b31a38260f6a780b"
	, run: 48460942014
	, job: 148860865349
	, workflow: "candidate-zend-gauge.yml"
	, title: "Build Workshop and Sidekick twice and run both installed PHP loaders"
	, setup: ["Check frozen inputs and install the PHP 8.4 test host","Build the ordinary standalone Wasm runtime"]
	, execution: label
	, uploadStep: "Retain receipt-verified archives, install locks, and PHP observations"
	, requireSuccess: true
	, maxMiB: 32
};

/**
 * Check the workflow, first-attempt job, log and original archive listing together.
 *
 * @param run - Command runner for this application.
 * @param job - Hosted job metadata.
 * @param list - Uploads listed for the workflow run.
 * @param artifact - Published package or hosted upload under review.
 * @param events - Ordered events from the hosted job.
 */
export function gaugeUpload(run,job,list,artifact,events)
{
	const lane=gaugeLane;
	checkInstalledSuiteOrigin(lane,lane.only,run,job,artifact);
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
	const keys=["id","name","digest","size_in_bytes","expired"];
	assert.deepEqual(keys.map(k=>list.artifacts[0][k]),keys.map(k=>artifact[k]));
	const checkout=job.steps.filter(s=>s.name==="Run actions/checkout@v6");
	assert.deepEqual(checkout.map(s=>[s.status,s.conclusion]),[["completed","success"],["completed","success"]]);
	assert.equal(events.filter(s=>s==="Two independent author roots, six reproducible handoffs, sixteen relocated executions.").length,1);
	checkUploadEvent(events,artifact);
}

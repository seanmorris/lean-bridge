/** @file Authenticate the original recursive field producer, including the selected runtime setup path. */
import assert from "node:assert/strict";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
export const envelopeLane={
	only: "zend-envelope"
	, tag: "zend-envelope"
	, artifactPrefix: ""
	, verifier: "840afcb1321711fb77b22df533b08139f7787ff8"
	, run: 48467619020
	, job: 148883545524
	, workflow: "candidate-zend-envelope.yml"
	, title: "Install the recursive record by name in Node and Chromium"
	, setup: [
		"Check out verifier"
		, "Check out the immutable candidate"
		, "Check the immutable checkout and verify the installer"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"]
	, execution: "Build and install each author route twice"
	, uploadStep: "Retain original packages, author inputs and all installed-call receipts"
	, requireSuccess: true
	, maxMiB: 48
};
/**
 * Require a successful envelope job and its corresponding hosted archive.
 *
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 * @param list - Uploads listed for the workflow run.
 * @param a - Archive metadata for the selected upload.
 * @param events - Ordered events from the hosted job.
 */
export function checkEnvelopeUpload(run,job,list,a,events)
{
	const lane=envelopeLane;checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	const step=n=>job.steps.filter(s=>s.name===n).map(s=>s.conclusion);
	const cold=step("Check out the exact Lean runtime sources for a cold build");
	assert.ok(cold.length===1 && ["success","skipped"].includes(cold[0]));
	assert.deepEqual(step("Build the pinned shared wasm32 runtime when not restored"),cold);
	assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
	const keys=["id","name","digest","size_in_bytes","expired"];
	assert.deepEqual(keys.map(k=>list.artifacts[0][k]),keys.map(k=>a[k]));
	for(const route of ["ordinary-source","reviewed-ir"])assert.equal(events.filter(s=>s===route+": 16 public PHP-Wasm field calls passed").length,2);
	assert.equal(events.filter(s=>s==="4 relocated builds, 64 installed PHP calls; receipt, package bytes and observations agree within each route.").length,1);
	checkUploadEvent(events,a);
}

/** @file Bind the four direct-resource builds to their original Actions upload. */
import assert from "node:assert/strict";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";

export const ticketLane={
	only: "zend-ticket"
	, tag: "zend-ticket"
	, artifactPrefix: ""
	, verifier: "bb869c667492eefbe43ffafed2a40149107fc7e4"
	, run: 48475040877
	, job: 148908418723
	, workflow: "candidate-zend-ticket.yml"
	, title: "Install direct resource callbacks by name in Node and Chromium"
	, setup: [
		"Check out verifier"
		, "Check out the immutable candidate"
		, "Check the immutable checkout and verify the installer"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"
	]
	, execution: "Build and install each author route twice"
	, uploadStep: "Retain original packages, author inputs and all installed-call receipts"
	, requireSuccess: true
	, maxMiB: 32
};
export const ticketUpload={id: 16366699463,size_in_bytes: 7788226,digest: "sha256:8231c11de444b4cee28fef18ad7e136b16aee4761e22beaac247d0c45f30d938"};
/**
 * Authenticate this terminal producer and the exact artifact reported in its log.
 *
 * @param run - Original workflow run.
 * @param job - Sole job in attempt one.
 * @param list - Artifact list from that run.
 * @param a - Selected artifact's own metadata.
 * @param events - Timestamp-stripped job events.
 */
export function checkTicketUpload(run,job,list,a,events)
{
	const lane=ticketLane;checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
	assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.runner_name);
	const step=n=>job.steps.filter(s=>s.name===n).map(s=>s.conclusion);
	for(const n of ["Check out the exact Lean runtime sources for a cold build","Build the pinned shared wasm32 runtime when not restored"])
		assert.deepEqual(step(n),["skipped"]);
	assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
	for(const [k,v] of Object.entries(ticketUpload))assert.equal(a[k],v,k);
	for(const k of ["id","name","digest","size_in_bytes","expired"])assert.equal(list.artifacts[0][k],a[k],k);
	for(const route of ["ordinary","reviewed"])assert.equal(events.filter(s=>s===route+": 16 named PHP-Wasm Ticket calls passed").length,2);
	assert.equal(events.filter(s=>s==="4 independent builds, 64 named PHP-Wasm Ticket arrangements; both routes reproducible.").length,1);
	checkUploadEvent(events,a);
}

/** @file Authenticate the single successful callback-exchange producer, its consumer events and its upload. */
import assert from "node:assert/strict";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";

export const exchangeUpload={id: 16373246056,size_in_bytes: 122274763,digest: "sha256:54ecd729c34e553f6e012c753002cc54e3fd58c6253805a3ac3eb0a0523983d5"};
export const exchangeLane={
	only: "wit-exchange",tag: "wit-exchange"
	, verifier: "34fd7e8f86f8ab85651187957d5dc8d96030cade"
	, run: 48485748511,job: 148944067951,workflow: "candidate-wit-exchange.yml"
	, title: "Rebuild Workshop twice and call both public callback providers"
	, setup: ["Run actions/setup-node@v6","Run ./candidate/.github/actions/bounded-apt","Install the pinned publisher tools"]
	, execution: "Compare independent builds and relocated clean consumers"
	, uploadStep: "Run actions/upload-artifact@v7",requireSuccess: true,maxMiB: 150
};

/**
 * Check identities before using any uploaded bytes or replaying a native launcher.
 *
 * @param run - Terminal Actions run.
 * @param job - Original hosted job.
 * @param list - Complete run artifact list.
 * @param artifact - Selected original upload metadata.
 * @param events - Timestamp-stripped runner events.
 * @param pin - Independently retained upload ID, byte length and digest.
 */
export function exchangeOrigin(run,job,list,artifact,events,pin)
{
	checkInstalledSuiteOrigin(exchangeLane,exchangeLane.only,run,job,artifact);
	assert.equal(job.runner_group_name,"GitHub Actions");
	assert.deepEqual(job.steps.filter(s=>s.name==="Run actions/checkout@v6").map(s=>s.conclusion),["success","success"]);
	assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
	assert.deepEqual({id: artifact.id,size_in_bytes: artifact.size_in_bytes,digest: artifact.digest},pin);
	for(const key of ["id","name","digest","size_in_bytes","expired"])assert.equal(list.artifacts[0][key],artifact[key]);
	const event="12 relocated executions recovered from typed callback refusal on the same registration and identified both equal-valued boxes.";
	assert.equal(events.filter(e=>e===event).length,2);
	checkUploadEvent(events,artifact);
}

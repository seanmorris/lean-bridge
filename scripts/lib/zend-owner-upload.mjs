/** @file Bind stock reinstalls and independent API replay to the same immutable hosted upload. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {zendOwnerOrigin} from "./repaired-zend-owner-builds.mjs";
import {singleSuccessorUpload} from "./successor-one-upload.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const verifier="a6b5d248d71534a4cee457434256fd92533b1dc2";
/**
 * Identify the PHP-Wasm ownership upload for a completed producer job.
 *
 * @param repair - Select the repaired product instead of the original control.
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 */
export function zendOwnerUpload(repair,run,job)
{
	if(!repair)
	{
		const o=zendOwnerOrigin,a={id: o.upload,size_in_bytes: o.bytes,digest: "sha256:"+o.archive};
		return {a,h: {run: o.run,job: o.job,attempt: 1,verifier: o.candidate,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}};
	}
	for(const id of [run,job])assert.ok(typeof id==="string"&&/^[1-9]\d*$/u.test(id)&&Number.isSafeInteger(Number(id)));
	assert.notEqual(run,"49087286973","The failed collections-runtime run supplies no ownership handoffs");
	const lane={
		run: Number(run)
		, job: Number(job)
		, verifier
		, tag: "repaired-zend-owners"
		, only: "repaired-zend-owners"
		, artifactPrefix: ""
		, artifactProduct: workshopPackageProduct
		, workflow: "candidate-zend-envelope.yml"
		, title: "Installed PHP-Wasm ownership across two packages in Node and Chromium"
		, setup: ["Check out verifier","Check out the immutable candidate","Check the immutable checkout and verify the installer","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available"]
		, execution: "Build primary and peer packages twice and exercise installed ownership"
		, uploadStep: "Retain owned PHP-Wasm packages and both original host reports"
		, requireSuccess: true
		, maxMiB: 160};
	const {a,log,events}=singleSuccessorUpload(lane);
	const restored="Verified exact-candidate shared runtime fbc32dc75641fc5d381ab6bddd05671cb59cad725d631e433cda14469ae1f25a from Actions upload 16235563113; no component reused.";
	assert.equal(events.filter(e=>e===restored).length,1,"The producer must restore and verify the ownership suite's own shared runtime");
	return {a,h: {run: lane.run,job: lane.job,attempt: 1,verifier,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)}};
}

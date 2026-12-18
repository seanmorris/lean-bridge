/** @file Bind the original record/proof uploads to the fixed npm corpus, including full versus result-only releases. */
import assert from "node:assert/strict";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {recordProducer} from "./successor-npm-record-origin.mjs";
import {installedRecordRows} from "./successor-npm-record-positions.mjs";

export const recordReceiptPins={
	"direct-proof": ["ad7d6302e04e692dece4fae35165d587649b10d95fd305ba985e5fa2fd0da427",16608418332,3437711,"f4fbb61e82ba2a77ffc076cb70fb07f5464cace5126a9cb45241bbf2d56b95cc"]
	, "nested-records": ["50148186613d830c32e4ce32393e8ff819b68f1426c299144e2bb20a29b3831f",16610209769,7244538,"0c53ec8350f85f4072efb9bb36a94dff71956384075096026b4047c5e607b2f2"]
};
/**
 * Verify terminal provenance, common runtime and actual per-variant public installations.
 *
 * @param suite - Named contract from the recorded job.
 * @param r - Reconstructed suite receipt.
 * @param corpus - Independently authenticated ordinary/reviewed direct npm packages.
 */
export function inventoryRecordPositions(suite,r,corpus)
{
	const [,upload,bytes,zip]=recordReceiptPins[suite],{checked}=r;
	assert.deepEqual([r.scope,r.suite,r.candidate,corpus.product,r.verifier,checked.candidate,checked.verifier],["successor-installed-npm-record-contract",suite,successorNpmProduct,successorNpmProduct,recordProducer,successorNpmProduct,recordProducer]);
	assert.deepEqual(r.hosted,{run: 48952548856,job: 150562959123,attempt: 1,conclusion: "success",suiteConclusion: "success",upload,bytes,digest: "sha256:"+zip});
	assert.equal(r.log,"6b985a17487910ca1e987d847b2bc4556dd950108f7ca16de7f6c742a8383548");
	const anchors=corpus.documents["npm-direct-corpus"].results.records;
	assert.deepEqual(anchors.map(v=>v.path),["ordinary-source","reviewed-ir"]);
	assert.deepEqual(anchors.map(v=>v.runtime),Array(2).fill("3084b0fea4dbfb049228c721a7f3a4b3f34e72f2e6b1c0a4b19c07aac7356776"));
	for(const row of checked.rows)assert.equal(row.facts.runtime,anchors[row.route.startsWith("ordinary")?0:1].runtime);
	return installedRecordRows(suite,checked);
}

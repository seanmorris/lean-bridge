/** @file Compare the real repaired record/proof handoffs and independent executions with their authenticated predecessors. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkRecordClientTrace} from "./repaired-npm-record-clients.mjs";
import {recordBuildFingerprints} from "./repaired-npm-record-inputs.mjs";
import {recordReceiptPins} from "./successor-npm-record-inventory.mjs";
import {repairedRecordProducer} from "./successor-npm-record-origin.mjs";
import {installedRecordRows} from "./successor-npm-record-positions.mjs";
const checkTraces=(s,r,rows)=>{
	assert.equal(r.fingerprint,recordBuildFingerprints[s]);assert.deepEqual(Object.keys(r.independent).sort(),rows.map(v=>v.route).sort());
	for(const row of rows)checkRecordClientTrace(row.clients,r.independent[row.route]);
};
/**
 * A historical control must have reinstalled the same named clients as its own original upload.
 *
 * @param previous - Approved earlier suite receipt.
 * @param r - Independent control installations, not evidence for a repaired release.
 */
export function checkRecordHistoricalControl(previous,r)
{
	const old=JSON.parse(previous),s=old.suite;assert.equal(sha256(previous),recordReceiptPins[s][0]);
	assert.deepEqual([r.scope,r.suite,r.candidate,r.verifier,r.hosted,r.log,r.original],["historical-npm-record-installs",s,old.candidate,old.verifier,old.hosted,old.log,sha256(canonicalJson(old.checked))]);
	checkTraces(s,r,old.checked.rows);
}
/**
 * Compare the actual releases. The ledger must additionally pin the exact job, uploads and receipt bytes.
 *
 * @param previous - Approved earlier suite receipt.
 * @param corpus - Repaired ordinary and reviewed direct npm release anchors.
 * @param r - Rebuilt packages, hosted executions and independent installs.
 */
export function compareRepairedRecords(previous,corpus,r)
{
	const s=r.suite,old=JSON.parse(previous);assert.equal(old.suite,s);assert.equal(sha256(previous),recordReceiptPins[s][0]);
	assert.equal(sha256(corpus),"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438");
	const anchor=JSON.parse(corpus),{checked,hosted}=r;
	assert.deepEqual([r.scope,r.candidate,checked.candidate,anchor.product,r.verifier,checked.verifier],["repaired-installed-npm-record-contract",workshopPackageProduct,workshopPackageProduct,workshopPackageProduct,repairedRecordProducer,repairedRecordProducer]);
	assert.deepEqual([hosted.run,hosted.job,hosted.attempt,hosted.conclusion,hosted.suiteConclusion],[49004822731,150729815292,1,"success","success"]);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&hosted.upload!==old.hosted.upload);
	assert.ok(Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=96*2**20);assert.match(hosted.digest,/^sha256:[0-9a-f]{64}$/u);assert.match(r.log,/^[0-9a-f]{64}$/u);
	const ids=installedRecordRows(s,checked);assert.deepEqual(ids,installedRecordRows(s,old.checked));assert.deepEqual(checked.sources,old.checked.sources);
	checkTraces(s,r,checked.rows);
	const anchors=anchor.documents["npm-direct-corpus"].results.records;assert.deepEqual(anchors.map(a=>a.path),["ordinary-source","reviewed-ir"]);
	const deliveries=checked.rows.map((row,i)=>{
		const before=old.checked.rows[i];assert.equal(row.route,before.route);
		for(const key of ["sourceTree","binding","ir","positions"])assert.deepEqual(row.facts[key],before.facts[key]);
		assert.equal(row.facts.runtime,anchors[row.route.startsWith("ordinary")?0:1].runtime);assert.equal(row.clients.source,before.clients.source);
		if(s==="nested-records")
		{
			assert.deepEqual(row.callers,before.callers);assert.equal(row.build.authorInputsSha256,before.build.authorInputsSha256);
			if(row.fin)assert.deepEqual(row.fin.contract,before.fin.contract);
		}
		else assert.equal(row.build.generatedLeanSha256,before.build.generatedLeanSha256);
		const changed=Object.keys(before.facts).filter(k=>canonicalJson(row.facts[k])!==canonicalJson(before.facts[k])).sort();
		return {route: row.route,earlier: before.facts.component,repaired: row.facts.component,changed};
	});
	return {positions: ids,deliveries};
}

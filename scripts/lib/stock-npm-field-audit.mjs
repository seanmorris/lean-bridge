/** @file Match fresh, non-replayed application outputs to both independently authenticated release families. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedFieldCases} from "./repaired-field-sdk-receipts.mjs";
import {repairedNpmCheckedCases} from "./repaired-npm-checked-receipts.mjs";
import {stockFieldOrigin,stockFieldSuites} from "./stock-npm-field-origin.mjs";

export const fieldAuditVerifier="371788ba86dbfa232157070c6f11f9f85897181f",fieldAuditRun=49463717670;

/**
 * Check complete canonical application output and recompute all original field or callback positions.
 *
 * @param suite - One of the seven named packages.
 * @param transcripts - The actual first-attempt files, keyed by release.
 */
export async function checkGuardedFieldReports(suite,transcripts)
{
	assert.deepEqual(Object.keys(transcripts).sort(),["control","repair"]);
	const control=await stockFieldOrigin(suite,"control"),repair=await stockFieldOrigin(suite,"repair");
	const corpus=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/npm-original-corpus.json",import.meta.url));
	const check=repair.callback?repairedNpmCheckedCases:verifiedRepairedFieldCases;
	const positions=check(suite,repair.raw,control.raw,corpus);
	const records={};
	for(const [mode,{parent,expected}] of Object.entries({control,repair}))
	{
		const digest=sha256(transcripts[mode]);
		assert.equal(digest,sha256(canonicalJson(expected)),suite+" "+mode+" named applications");
		records[mode]={parent,digest};
	}
	return {records,positions: sha256(canonicalJson(positions))};
}

/**
 * Rebuild the expected public reports and positions from both release families.
 * The online checker separately authenticates each job, upload and log.
 *
 * @param reports - All seven independently checked downstream jobs, keyed by suite.
 */
export async function checkFieldAuditBatch(reports)
{
	assert.deepEqual(Object.keys(reports).sort(),stockFieldSuites.toSorted());
	const jobs=new Set(),uploads=new Set();
	for(const suite of stockFieldSuites)
	{
		const r=reports[suite],{hosted}=r;
		assert.deepEqual([hosted.verifier,hosted.run],[fieldAuditVerifier,fieldAuditRun]);
		for(const id of [hosted.job,hosted.upload,hosted.bytes])assert.ok(Number.isSafeInteger(id)&&id>0);
		assert.match(hosted.log,/^[a-f0-9]{64}$/u);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);
		jobs.add(hosted.job);uploads.add(hosted.upload);
		const pair={};
		for(const mode of ["control","repair"])pair[mode]=canonicalJson((await stockFieldOrigin(suite,mode)).expected);
		const expected=await checkGuardedFieldReports(suite,pair);
		assert.deepEqual(r,{scope: "hosted-stock-npm-field-process-audit",suite,hosted,...expected});
	}
	assert.equal(jobs.size,stockFieldSuites.length);assert.equal(uploads.size,stockFieldSuites.length);
}

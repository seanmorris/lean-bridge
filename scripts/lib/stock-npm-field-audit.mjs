/** @file Match fresh, non-replayed application outputs to both independently authenticated release families. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedFieldCases} from "./repaired-field-sdk-receipts.mjs";
import {repairedNpmCheckedCases} from "./repaired-npm-checked-receipts.mjs";
import {stockFieldOrigin} from "./stock-npm-field-origin.mjs";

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

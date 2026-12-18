/** @file Reconcile fresh guarded Composer installs with both original six-suite releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedComposerInventory} from "./repaired-composer-inventory.mjs";
import {composerUploads} from "./successor-native-php-inventory.mjs";

export const composerAuditSuites=Object.keys(composerUploads).sort();
const read=dir=>readFile(new URL("../../docs/evidence/"+dir+"/native-php-corpus-hosted.json",import.meta.url));
const digest=r=>sha256(canonicalJson(r));

/**
 * Reconstruct both reports for every suite without treating a repaired upload as its control.
 * The six installed graphs and application observations must match exactly, including library hashes.
 *
 * @param control - Verified historical suite from the original producer.
 * @param repair - Independently verified repaired producer and named installs.
 */
export function originalComposerControl(control,repair)
{
	assert.equal(control.suite,repair.suite);
	assert.notEqual(control.hosted.upload,repair.hosted.upload);
	return {
		scope: "historical-composer-install-control"
		, product: control.candidate,suite: control.suite
		, upload: control.hosted.upload,identity: repair.inputs
		, routes: repair.fresh
	};
}

/**
 * Check all twelve complete client reports, then retain only their reproducible digests.
 *
 * @param results - Full canonical installer results, or the retained audit when replaying.
 * @param retained - Reconstruct the retained report from authenticated release digests.
 */
export async function checkComposerProcessAudit(results,retained=false)
{
	const earlier=await read("successor-c601940"),current=await read("package-repair-f3376a0");
	assert.equal(sha256(current),"d9128279dac27b0a83825fa3448385adf9a1bd4964c3f404074497e8ec7cfc18");
	const {suites,positions}=JSON.parse(current),old=JSON.parse(earlier).suites;
	assert.deepEqual(repairedComposerInventory(earlier,suites),positions);
	const inputs=retained?results.reports:results;
	assert.deepEqual(Object.keys(inputs).sort(),["control","repair"]);
	const reports={};
	for(const mode of ["control","repair"])
	{
		assert.deepEqual(Object.keys(inputs[mode]).sort(),composerAuditSuites);
		reports[mode]={};
		for(const suite of composerAuditSuites)
		{
			const target=mode==="control"?originalComposerControl(old[suite],suites[suite]):suites[suite];
			const actual=inputs[mode][suite];
			reports[mode][suite]=digest(target);
			assert.equal(retained?actual:sha256(actual),reports[mode][suite],mode+"/"+suite+" changed guarded installer report");
		}
	}
	const audit={
		scope: "guarded-stock-composer-corpus",reports
		, control: sha256(earlier),repair: sha256(current)
		, positions: digest(positions)
	};
	if(retained)assert.deepEqual(results,audit);
	return audit;
}

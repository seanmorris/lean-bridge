/** @file Separate identically named upload events from neighboring Composer jobs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkTrialBatches} from "../../scripts/lib/candidate-trial-origin.mjs";
import {checkComposerInstallations} from "../../scripts/lib/candidate-composer-package-replay.mjs";
import {composerHostSpec as spec} from "../../scripts/lib/candidate-composer-signature-replay.mjs";
import {encodeComposerTrial,decodeComposerTrial} from "../../scripts/lib/candidate-composer-trial-pool.mjs";
test("batch windows cannot borrow identically named route/pass events from their neighbours",()=>{
	const hash=i=>String(i).repeat(64),batches=Object.entries(spec.batches);
	const windows=batches.map(([,v],i)=>[...spec.groups.flatMap(g=>["first","second"].flatMap(p=>[g+"/"+p+": "+v.start,g+"/"+p+" verified "+hash(i)])),v.finish+hash(i)]);
	const check=lines=>checkTrialBatches(lines,spec.groups,spec.batches);
	const all=windows.flat();assert.deepEqual(check(all).series.defaults["ordinary-source"],[hash(0),hash(0)]);
	assert.throws(()=>check(windows[1].concat(windows[0],windows[2])));
	assert.throws(()=>check(all.toSpliced(3,1)));assert.throws(()=>check([...all,...windows[2]]));
});
test("check the relocated PHP installation against real archived Composer, dependency and caller inputs",()=>{
	const previous=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/php-direct-fin.json",import.meta.url))).routes["ordinary-source"];
	const {group,originals,packages: {php}}=previous,p={...php,artifact: {sha256: php.archive}},client=originals[0].clients["php-native"];
	checkComposerInstallations(client,p,group.tools);
	const pool={},used=new Set(),compact=encodeComposerTrial(originals[0],pool);
	assert.deepEqual(decodeComposerTrial(compact,pool,used),originals[0]);assert.equal(used.size,2);
	const corrupt=structuredClone(pool);delete corrupt[compact.clients["php-native"].observations[0].tools];
	assert.throws(()=>decodeComposerTrial(compact,corrupt,new Set()));
	for(const change of [o=>{o.feed["component.zip"].sha256=o.feed["brick-math-1.0.0.zip"].sha256;},o=>{o.closure.packageFileSetSha256=o.closure.vendorFilesSha256;},o=>{o.closure.receiptSha256=o.closure.toolsSha256;},o=>{o.tools={};}])
{
		const bad=structuredClone(client);change(bad.observations[1]);assert.throws(()=>checkComposerInstallations(bad,p,group.tools));
}
});

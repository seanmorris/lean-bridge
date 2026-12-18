/** @file Reconcile three CPAN uploads and distinguish callable identity from callback payloads. */
import assert from "node:assert/strict";
import {compareRepairedCpanDeliveries} from "./repaired-cpan-deliveries.mjs";
import {repairedCpanOwnershipCases} from "./repaired-cpan-ownership.mjs";
import {perlCorpusReceipts} from "./successor-perl-observations.mjs";
/**
 * Require all ABI/mode combinations for both Lean authoring routes before counting a single suite.
 *
 * @param earlier - Actual previous-release receipt bytes by suite.
 * @param ownership - Original independently checked Perl ownership contract.
 * @param suites - Reinstalled repaired-release records.
 */
export function repairedCpanInventory(earlier,ownership,suites)
{
	const names=Object.keys(perlCorpusReceipts).sort(),positions=new Set(),logs=new Set(),uploads=new Set(),jobs=new Set(),direct=[];
	assert.deepEqual(Object.keys(suites).sort(),names);assert.deepEqual(Object.keys(earlier).sort(),names);
	for(const suite of names)
	{
		const r=suites[suite],facts=compareRepairedCpanDeliveries(suite,earlier[suite],r);
		assert.deepEqual([r.positions,r.deliveries],[facts.positions,facts.deliveries]);assert.equal(r.hosted.conclusion,"success");
		logs.add(r.log);uploads.add(r.hosted.upload);jobs.add(r.hosted.run+"/"+r.hosted.job);for(const p of facts.positions)positions.add(p);
		if(suite==="perl-callables")
		{const ids=repairedCpanOwnershipCases(ownership,r);assert.deepEqual(r.directPositions,ids);direct.push(...ids);}
	}
	assert.deepEqual([positions.size,logs.size,uploads.size,jobs.size,direct.length],[256,1,3,1,4]);
	for(const p of direct)
	{assert.ok(!positions.has(p));positions.add(p);}
	return [...positions].sort();
}

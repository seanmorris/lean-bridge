/** @file Separate correct output from loading the correct WIT SDK after moving a consumer. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

const suiteIds=["native-wit-callables","native-wit-structured-callables","native-wit-compounds","wit-collections"];
/**
 * Bind every observed SDK provider to the archived library digests for its specific author route.
 * Only the shipped metadata decides the verdict; a successful experimental control never counts.
 *
 * @param replay - Observations for the four installed WIT suites.
 * @param originals - Authenticated hosted evidence for those same suites.
 */
export function witSdkVerdict(replay,originals)
{
	assert.equal(replay.scope,"native-wit-default-sdk-relocation");assert.equal(replay.schemaVersion,1);
	assert.deepEqual(Object.keys(replay.suites).sort(),suiteIds.toSorted());
	const failed=[],wrongSdk=[],controlFailures=[];let sdks=0;
	for(const id of suiteIds)
	{
		const origin=originals[id],s=replay.suites[id],rows=origin.rows??origin.routes;
		assert.equal(origin.candidate,replay.candidate);assert.equal(s.upload,origin.hosted.digest);assert.equal(s.trials.length,2);
		const hashes=Object.fromEntries(rows.map(r=>[r.path,sha256(JSON.stringify(r.facts.libraries))]));
		assert.equal(new Set(Object.values(hashes)).size,2);
		for(const route of ["ordinary-source","reviewed-ir"])
		{
			const t=s.trials.find(r=>r.route===route),row=rows.find(r=>r.path===route);assert.ok(t);assert.ok(row);
			assert.deepEqual([t.archive,t.caller,t.receipt,t.unchangedBinaries],[row.archive.sha256,row.facts.caller,row.receipt,true]);sdks++;
			for(const stage of ["installed","relocated","reoccupied"])for(const integration of ["stock","control"])
			{
				const seen=t[stage][integration];assert.ok(Array.isArray(seen.paths));
				if(seen.outcome==="missing-library")
				{
					assert.ok(Object.hasOwn(row.facts.libraries,"lib/"+seen.missing));
				}
				else
				{
					assert.ok(Object.hasOwn(hashes,seen.selectedRoute));assert.equal(seen.librarySet,hashes[seen.selectedRoute]);
					assert.equal(seen.checks,row.facts.checks);
					assert.equal(seen.outcome,seen.selectedRoute===route?"matched":"wrong-sdk");
					if(seen.outcome==="wrong-sdk")assert.equal(stage,"reoccupied");
				}
				if(stage==="installed")assert.equal(seen.outcome,"matched","Baseline must succeed on a compatible host");
				if(seen.outcome==="matched")continue;
				const detail={id,route,stage,outcome: seen.outcome};
				if(integration==="control")controlFailures.push(detail);
				else
				{
					failed.push(detail);if(seen.outcome==="wrong-sdk")wrongSdk.push({...detail,loaded: seen.selectedRoute});
				}
			}
		}
	}
	return {receipt: "wit-sdk-default-moves",status: failed.length?"blocked":"passed",sdks,failed,wrongSdk,controlFailures,contributesInstalledRows: 0};
}

/**
 * Load only the immutable uploads, receipt pins and local replay for the frozen candidate.
 *
 * @param read - Evidence reader.
 * @param ledger - Candidate archive pins.
 */
export function frozenWitSdkMoves(read,ledger)
{
	const probe=read("wit-sdk-default-moves");assert.equal(sha256(probe),ledger.witSdkDeploymentSha256);
	const originals={};
	for(const id of suiteIds)
	{
		const bytes=read(id),pin=id==="wit-collections"?ledger.componentFieldCorpus[id]:ledger.witCorpus[id.slice(7)];
		assert.equal(sha256(bytes),pin.sha256);const r=JSON.parse(bytes);assert.equal(r.hosted.digest,pin.digest);originals[id]=r;
	}
	return witSdkVerdict(JSON.parse(probe),originals);
}

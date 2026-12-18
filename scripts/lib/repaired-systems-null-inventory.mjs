/** @file Attribute repaired HostNull cases to exact route archives, separate installs and actual lifecycle results. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";
import {checkNamedSystemsNullRust,checkSystemsNullInputs} from "./repaired-systems-null.mjs";
import {nullableProduct,nullableStockPositions} from "./successor-host-null.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const routes=["ordinary","reviewed"],pins={
	ordinary: {id: 16631517942,bytes: 214738798,digest: "sha256:b59b5e815c7bcd6174302cdc76c69a50993d62bd36e10eed4b296e5363db50dd"}
	, reviewed: {id: 16632161030,bytes: 214746806,digest: "sha256:c1a7e52a5e9c6f295f52d2352b3b66e98f9d71a25052d64f651d7ddf042847fa"}
};
/**
 * Recheck the original direct and CMake launches, not just their recorded case IDs.
 * The earlier report omitted its source list. Only the installer differs from the
 * pinned baseline; authenticate the reconstructed list before using any callers.
 *
 * @param old - Earlier deployment report with both author routes.
 * @param original - Baseline route rows with the original source manifests.
 */
export function historicalSystemsNullPositions(old,original)
{
	assert.deepEqual([old.candidate,old.verifier,old.provenance.run,old.provenance.job],
		[nullableProduct,"1cc436d32215258e851b8c27629f4c914f12ab45",48877917885,150311450523]);
	assert.deepEqual(Object.keys(old.records).sort(),routes);
	const ids=[];
	for(const route of routes)
	{
		const row=old.records[route],base=original.find(x=>x.route===route);
		const sources={...base.sources,"tests/helpers/copied-fixture-install.mjs": "625e746164ec27fab4cf42b95e82967a9fafabdc9623a3be30b28e540fcca83c"};
		checkSystemsNullInputs(sources,true);
		const observed=nullableStockPositions({...row,route,sources},base);
		assert.deepEqual(observed,row.positions);
		ids.push(...observed);
	}
	assert.deepEqual(ids.sort(),old.observed);
	return ids;
}

/**
 * The hosted consumer and package rebuilds must stand on their own. Historical controls
 * identify the original programs and semantics, and never qualify a missing new execution.
 *
 * @param baseline - Original four-host consumer receipt.
 * @param prior - Earlier fixed product with unaided CMake and pkg-config executions.
 * @param control - Separate named Cargo installs of the historical crates.
 * @param r - Independently authenticated repaired uploads; ledger additionally pins entire receipt.
 * @param existing - Previously credited repaired positions.
 */
export function repairedSystemsNullPositions(baseline,prior,control,r,existing)
{
	assert.equal(sha256(baseline),"94f3993c00d5ab406706b01712cf13beb25efdde8ab9ce4658229f31d6335a98");
	assert.equal(sha256(prior),"3684a6cc86bfc6f2ceeea4cf51a71bb5df77a32e3e79140a5414305b80049672");
	assert.equal(sha256(control),"e829859e440e142cd6920c804bd20c42189b1fddfaa4d767bb551fe6b6ba38e0");
	const original=JSON.parse(baseline).report.rows,old=JSON.parse(prior),named=JSON.parse(control),p=r.provenance;
	const earlier=historicalSystemsNullPositions(old,original);
	assert.deepEqual([r.scope,r.candidate,r.verifier,p.run,p.job,p.attempt],["repaired-systems-host-null",workshopPackageProduct,"7e9280dab46cde036904cb0e00609295d7b81f4a",49008877410,150742921383,1]);
	assert.equal(p.logSha256,"6301d8d94a8803f0d82284fb49939a75f6a7cd1ddbaf8fcc061db53ef0af598d");
	assert.deepEqual(p.deploymentUpload,{id: 16632286347,bytes: 8038,digest: "sha256:d8a171b104ea83f0b86bdb4bd1eb74e0ef51344e58637686ed08e56a661ce5c7"});
	assert.deepEqual([named.scope,named.candidate,named.parent],["historical-host-null-named-cargo",old.candidate,sha256(prior)]);
	assert.deepEqual(Object.keys(r.records).sort(),routes);const all=[],roots=new Set(),archives=new Set();
	for(const route of routes)
	{
		const v=r.records[route],before=old.records[route],base=original.find(x=>x.route===route);assert.deepEqual(v.upload,pins[route]);
		checkSystemsNullInputs(v.sources);assert.equal(v.builds.length,2);
		for(const {cache,tap,report} of v.builds)
		{
			assert.deepEqual([cache.receipt,cache.policy],[v.facts.receipt,"off"]);
			for(const h of [cache.root,cache.output,tap,report])assert.match(h,/^[0-9a-f]{64}$/u);
			roots.add(cache.root);roots.add(cache.output);
		}
		const facts=(record)=>({...record.packages.rust,caller: record.local.direct.rust.caller,registry: record.facts.artifacts["dependency-handoff/rust-dependencies.tar.gz"]});
		checkNamedSystemsNullRust(named.rows[route],facts(before));checkNamedSystemsNullRust(v.cargo,facts(v));checkNamedSystemsNullRust(v.local.cargo,facts(v));
		comparePortableInstalls("rust",v.local.cargo,v.cargo);assert.deepEqual(v.cargo.observations,named.rows[route].observations);
		assert.equal(v.executions.length,2);
		for(const [i,rows] of v.executions.entries())
		{
			assert.deepEqual(rows.map(o=>o.profile),Object.keys(systemsHostNull));
			for(const [j,o] of rows.entries())
			{
				const {executableSha256,receiptSha256,packageFileSetSha256,...behavior}=o,pkg=v.packages[o.profile];
				assert.match(executableSha256,/^[0-9a-f]{64}$/u);assert.deepEqual([receiptSha256,packageFileSetSha256],[pkg.inner,pkg.fileSet]);archives.add(pkg.archive);
				const {receiptSha256: embedded,packageFileSetSha256: files,...originalBehavior}=base.observations[i][j];
				assert.deepEqual([embedded,files],[base.packages[o.profile].inner,base.packages[o.profile].fileSet]);assert.deepEqual(behavior,originalBehavior);
			}
		}
		const ids=nullableStockPositions({...v,route},base);assert.deepEqual(ids,before.positions);assert.deepEqual(ids,v.positions);all.push(...ids);
	}
	assert.equal(roots.size,8);assert.equal(archives.size,8);
	assert.equal(new Set(all).size,40);assert.deepEqual(all.sort(),earlier);assert.deepEqual(all,r.observed);
	assert.ok(all.every(k=>!existing.has(k)));return all;
}

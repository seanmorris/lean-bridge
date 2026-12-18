/** @file Assign only the public synchronous iterator and host-object field positions exercised by both releases. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkGapRow} from "./candidate-npm-gap-clients.mjs";
import {repairedSyncGapProducer,repairedSyncGapJob} from "./candidate-npm-gap-origin.mjs";
import {compareGapExecutions,compareNamedGap,syncGapParents} from "./repaired-npm-gap-deliveries.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hex=h=>assert.match(h,/^[0-9a-f]{64}$/u),hash=v=>sha256(canonicalJson(v));
/**
 * Require the same authored interface, two real package identities and full reproducible consumer results.
 *
 * @param module - Pulls (iterator) or Gauge (object in a field).
 * @param previous - Independently pinned earlier public caller and author receipts.
 * @param r - Repaired producer builds, first-attempt hosted check and fresh offline installs.
 */
export function repairedSyncGapPositions(module,previous,r)
{
	assert.ok(Object.hasOwn(syncGapParents,module));assert.equal(sha256(previous),syncGapParents[module]);
	const product=workshopPackageProduct,verifier=repairedSyncGapProducer,old=JSON.parse(previous).local.original;
	assert.deepEqual([r.scope,r.module,r.product,r.verifier],["replayed-repaired-named-sync-gap",module,product,verifier]);
	const p=r.provenance;assert.deepEqual([p.run,p.job,p.attempt],[repairedSyncGapJob.run,repairedSyncGapJob.job,1]);
	assert.ok(Number.isSafeInteger(p.upload)&&p.upload>0&&p.upload!==old.upload);
	assert.ok(Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=64*2**20);assert.match(p.digest,/^sha256:[a-f0-9]{64}$/u);hex(p.log);assert.notEqual(p.digest,old.digest);
	const builds=r.builds,rows=builds.rows;assert.deepEqual([builds.schemaVersion,builds.scope,builds.candidate,builds.verifier],[1,"twice-built-npm-"+module,product,verifier]);
	assert.deepEqual(rows.map(f=>[f.module,f.route]),old.builds.map(f=>[f.module,f.route]));
	const selected=rows.filter(f=>f.module===module),[a,b]=selected,peer=rows.find(f=>f.module==="Inspector");
	assert.notEqual(a.component.sha256,b.component.sha256);assert.notEqual(a.receipt,b.receipt);
	for(const [i,f] of rows.entries())
	{
		const ref=old.builds[i];for(const k of ["tree","ir","review","binding"])assert.equal(f[k],ref[k]);
		for(const h of [f.receipt,f.compiler,f.extractor,f.declarations,f.side,f.main,f.runtimeIdentity,f.runtime.sha256,f.component.sha256])hex(h);
		assert.deepEqual([f.runtime,f.main,f.runtimeIdentity],[a.runtime,a.main,a.runtimeIdentity]);
		if(peer)
		{hex(f.broker);assert.equal(f.broker,peer.broker);}else assert.equal(f.broker,null);
	}
	if(peer)for(const f of selected)assert.notEqual(f.side,peer.side);
	compareGapExecutions(r.hosted,r.independent);
	for(const clients of [r.hosted,r.independent])
	{
		assert.deepEqual([clients.scope,clients.module,clients.product,clients.verifier,clients.builds],["repaired-named-sync-clients",module,product,verifier,hash(builds)]);
		for(const [group,replays] of Object.entries(clients.groups))
		{
			const node=group==="node";for(const [i,row] of replays.entries())checkGapRow(module,row,selected[i],peer,node);
			compareNamedGap(module,{original: {builds: rows},rows: replays},previous,false,!node);
		}
	}
	const [shape,position]=module==="Pulls"?["iterator","signature"]:["host-object","field"];
	return npmContractProfiles.flatMap(profile=>["ordinary-source","reviewed-ir"].map(route=>[profile,shape,route,position].join("/"))).sort();
}
/**
 * Do not admit partial, interchanged, historical or mixed-job uploads.
 *
 * @param previous - Original public caller receipts by module.
 * @param suites - Both new producer uploads and independent caller results.
 */
export function repairedSyncGapInventory(previous,suites)
{
	const names=Object.keys(syncGapParents).sort(),positions=new Set(),uploads=new Set(),digests=new Set(),logs=new Set();
	assert.deepEqual(Object.keys(suites).sort(),names);assert.deepEqual(Object.keys(previous).sort(),names);
	for(const module of names)
	{
		const r=suites[module];for(const id of repairedSyncGapPositions(module,previous[module],r))positions.add(id);
		uploads.add(r.provenance.upload);digests.add(r.provenance.digest);logs.add(r.provenance.log);
	}
	assert.deepEqual([positions.size,uploads.size,digests.size,logs.size],[20,2,2,1]);return [...positions].sort();
}
/**
 * Admit only the two original uploaded archives, not just a consistent pair of replay reports.
 *
 * @param previous - Original accepted author and consumer contracts.
 * @param bundle - Actual repaired release receipts and independent runs.
 */
export function qualifiedSyncGapCases(previous,bundle)
{
	assert.equal(bundle.scope,"reinstalled-sync-iterator-and-host-object-field");
	const pins={
		Pulls: [16624907363,6747124,"sha256:6a15caf85a4fd0fe355c5d7be3611041ba0591225e34c2d0d303e6823baf9e21"]
		, Gauge: [16624458904,10131011,"sha256:36ba3856c81d668fa3180dc378950080676b408377d1c9f12998ecad4e6cec72"]
	};
	for(const [module,pin] of Object.entries(pins))
	{
		const h=bundle.suites[module].provenance;assert.deepEqual([h.upload,h.bytes,h.digest],pin);
		assert.equal(h.log,"b2a592110a8683bc39a361d3d197b35648577c60b3d8e105fc4b9670495a9ce9");
	}
	const ids=repairedSyncGapInventory(previous,bundle.suites);assert.deepEqual(ids,bundle.positions);return ids;
}

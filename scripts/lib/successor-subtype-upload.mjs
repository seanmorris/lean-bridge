/** @file Check independent build markers and the separate, deduplicated second upload. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockSubtype,subtypeProduct} from "./successor-native-subtype.mjs";

export const subtypeOrigin={run: 48884544379,job: 150334727723,verifier: "260c7ade15b7208d4d492af5dd640e3373ce7239"};

/**
 * Reject cache reuse and repeated project or output roots, even between authoring routes.
 *
 * @param marker - The independently uploaded build marker.
 * @param record - The marker committed to by the comparison log.
 * @param receipt - Digest of the verified package set.
 * @param roots - All build roots already used by this run.
 */
export function checkBuildMarker(marker,record,receipt,roots)
{
	assert.deepEqual(marker,record);
	assert.deepEqual(Object.keys(marker).sort(),["output","policy","project","receipt"]);
	assert.deepEqual([marker.policy,marker.receipt],["off",receipt]);
	for(const id of [marker.project,marker.output])
	{
		assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id),"Repeated independent build root");roots.add(id);
	}
}

/**
 * Only deduplicate the archives when the second upload identifies exactly the same release.
 *
 * @param first - Full package set previously verified against its archives.
 * @param second - Independently authenticated second receipt upload.
 * @param receipt - Expected digest from the second build.
 */
export async function checkSecondReceipt(first,second,receipt)
{
	const name="package-set-receipt.json",files=[name,name+".sha256"];
	assert.deepEqual((await readdir(second)).sort(),files);
	for(const file of files)
	{
		const bytes=await readFile(join(second,file));assert.deepEqual(bytes,await readFile(join(first,file)));
		if(file===name)assert.equal(sha256(bytes),receipt);
	}
}

/**
 * Admit only the eight callback positions exercised on both deployments in both builds.
 *
 * @param r - Independently verified hosted native Subtype receipt.
 */
export function stockSubtypePositions(r)
{
	const h=r.hosted;
	assert.deepEqual([r.scope,r.candidate,r.verifier,h.run,h.job,h.attempt],["successor-stock-c-family-callback-subtypes",subtypeProduct,subtypeOrigin.verifier,subtypeOrigin.run,subtypeOrigin.job,1]);
	return checkStockSubtypeObservations(r);
}
/**
 * Validate the actual cache, public API and relocation traces after a caller has authenticated the run.
 *
 * @param r - Installation evidence for the selected release.
 */
export function checkStockSubtypeObservations(r)
{
	const h=r.hosted,hosts=["c","cpp"],routes=["ordinary","reviewed"];
	const {schemaVersion,candidate,verifier,authors,inputs,contract,trials}=r;
	assert.equal(schemaVersion,1);assert.match(r.log,/^[a-f0-9]{64}$/u);
	assert.equal(sha256(canonicalJson({schemaVersion,candidate,verifier,authors,inputs,contract,trials})),r.comparison);
	assert.deepEqual(r.contract,{shape: "subtype",constructor: "CallbackSubtypes.checkedPositive",payload: ["nat"],positions: ["callback-parameter","callback-result"]});
	assert.deepEqual(Object.keys(h.uploads).sort(),["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"]);
	assert.equal(new Set(Object.values(h.uploads).map(a=>a.upload)).size,5);for(const a of Object.values(h.uploads))assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.deepEqual(r.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(r.trials[0].packs,r.trials[1].packs);
	const roots=new Set();
	for(const t of r.trials)for(const route of routes)
	{
		const pack=t.packs[route],marker=t.cache[route];
		checkBuildMarker(marker,{policy: "off",project: marker.project,output: marker.output,receipt: pack.receipt},pack.receipt,roots);
		for(const profile of hosts)
		{
			const v=pack.packs[profile],o=r.observations[t.pass],calls=o.report.reports.filter(x=>x.route===route&&x.profile===profile);
			assert.equal(calls.length,1);assert.deepEqual([calls[0].checks,calls[0].receiptSha256,calls[0].consumerSha256],[v.checks,pack.receipt,v.caller]);
			const row={profile,receipt: pack.receipt,caller: v.caller,archive: v.archive,manifest: v.manifest,binding: pack.binding,checks: v.checks,stdout: sha256("callback-subtype-native-ok:"+v.checks+"\n")};
			checkStockSubtype(o.traces[route][profile],row,v.libraries);
		}
	}
	const ids=hosts.flatMap(p=>["ordinary-source","reviewed-ir"].flatMap(route=>r.contract.positions.map(s=>[p,"subtype",route,s].join("/")))).sort();
	assert.deepEqual(r.observedPositions,ids);return ids;
}

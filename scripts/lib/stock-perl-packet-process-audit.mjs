/** @file Rebuild each guarded stock CPAN report from its own authenticated original, retaining per-install file inventories. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {earlierPerlPackets} from "./repaired-perl-packet-builds.mjs";
import {
	compareStockPacketInstalls,packetRoutes,qualifyStockPerlPackets
	, stockPacketControlPin,stockPacketRepairPin,unpackStockPerlPackets
} from "./stock-perl-packet-batch.mjs";

const hash=value=>sha256(canonicalJson(value));
const pins={control: stockPacketControlPin,repair: stockPacketRepairPin};
const keys=packetRoutes.map(([suite,route])=>suite+"/"+route);

/**
 * Reconstruct all bytes including the trial's embedded hash. Never normalize the observed application,
 * caller, installed XS binaries, package identities, or the before/after move comparison.
 *
 * @param original - One pinned control or repaired group.
 * @param delta - Complete fresh group digest and eight ordered directory fingerprints.
 */
export function restorePacketGroup(original,delta)
{
	const row=structuredClone(original);
	assert.deepEqual(Object.keys(delta).sort(),["digest","files"]);
	assert.equal(delta.files.length,8);
	for(const [i,installation] of row.client.installs.entries())
		installation.files=delta.files[i];
	const {route,release,client}=row;
	row.trial.original=hash({route,pass: "stock",release,clients: {perl: client}});
	compareStockPacketInstalls(original,row);
	assert.equal(hash(row),delta.digest,original.suite+"/"+route+" payload mismatch");
	return row;
}

/**
 * Accept only a complete pair of six-route batches. During collection compare each entire fresh report
 * to the reconstruction. During offline replay recheck all twelve reconstructed trials and their producers.
 *
 * @param reports - Full reports from the collector or compact deltas from the archived receipt.
 * @param full - True only during collection from the independent installer.
 */
export async function stockPacketAudit(reports,full=false)
{
	assert.deepEqual(Object.keys(reports).sort(),["control","repair"]);
	const batches={},compact={};
	for(const mode of ["control","repair"])
	{
		assert.deepEqual(Object.keys(reports[mode]).sort(),keys.toSorted());
		const name="perl-packet-stock-"+(mode==="control"?"control":"installs")+".json.gz";
		const raw=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
		const batch=unpackStockPerlPackets(raw,pins[mode]);compact[mode]={};
		batch.groups=batch.groups.map(original=>{
			const key=original.suite+"/"+original.route,r=reports[mode][key];
			const delta=full?{digest: hash(r),files: r.client.installs.map(v=>v.files)}:r;
			const actual=restorePacketGroup(original,delta);
			if(full)assert.deepEqual(actual,r);
			compact[mode][key]=delta;return actual;
		});
		batches[mode]=batch;
	}
	const positions=await qualifyStockPerlPackets(await earlierPerlPackets(),batches.control,batches.repair,new Set());
	return {scope: "guarded-stock-perl-packet-applications",pins,positions,reports: compact};
}

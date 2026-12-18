/** @file Inspect three independently authored Cargo handoffs without running a compiler. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {rustWorkerCrate} from "./candidate-rust-worker-crate.mjs";

/**
 * Authenticate both original archives per route and require an automatically resolved shared provider.
 * An archive inspection by itself never qualifies an installed consumer.
 *
 * @param root - Release directory containing ordinary, reviewed and independent peer handoffs.
 */
export async function rustWorkerHandoffs(root)
{
	const releases={};
	for(const route of ["ordinary","reviewed","peer"])
	{
		const dir=join(root,route),path=join(dir,"package-set-receipt.json");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: path});
		assert.deepEqual(result.profiles,["native-rust-host-v1"]);assert.equal(result.archives,2);
		const name=route==="peer"?"peer":"workshop",bytes=await readFile(join(dir,"archives",name+"-1.0.0.crate"));
		releases[route]={receipt: result.receiptSha256,...rustWorkerCrate(bytes,receipt,name)};
	}
	const {ordinary,reviewed,peer}=releases,all=Object.values(releases);
	for(const key of ["source","componentIdentity","receipt"])assert.equal(new Set(all.map(r=>r[key])).size,3,key);
	assert.equal(new Set(all.map(r=>r.component.sha256)).size,3);
	for(const key of ["runtime","compiler","support"])for(const r of [reviewed,peer])assert.deepEqual(r[key],ordinary[key]);
	assert.deepEqual([ordinary.reviewed,peer.reviewed,reviewed.reviewed],[null,null,ordinary.publicIr]);
	assert.equal(reviewed.publicIr,ordinary.publicIr);assert.equal(reviewed.binding,ordinary.binding);
	assert.notEqual(peer.binding,ordinary.binding);
	for(const r of [reviewed,peer])assert.equal(r.api.signatures,ordinary.api.signatures);
	return releases;
}

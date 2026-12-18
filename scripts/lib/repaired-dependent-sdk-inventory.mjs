/** @file Require both repaired Fin authors and all three live-bound downstream programs on each product. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkStockRecord} from "./repaired-native-signature-inventory.mjs";
import {checkStockSdkProducer} from "./repaired-stock-sdk-origin.mjs";
import {liveSdkPositions,verifiedLiveSdkPositions} from "./successor-dependent-sdk-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Verify the two dependent Fin builds and the three applications bound to each release.
 *
 * @param controlBytes - Original installation control, before decoding and verification.
 * @param producer - Compiler records for the repaired release.
 * @param apps - Execution results from the installed applications.
 * @param existing - Positions already credited by other release receipts.
 */
export async function repairedDependentSdkCases(controlBytes,producer,apps,existing)
{
	assert.equal(sha256(controlBytes),"c9d45b90743014e5773516071b66e0699879dfd5e6d305f9fefd958c0010de7d");
	const family="dependent-fin";assert.equal(producer.product,workshopPackageProduct);
	const old=await checkStockSdkProducer(family,producer),ids=verifiedLiveSdkPositions(old);
	assert.deepEqual(producer.hosted,{
		attempt: 1
		, bytes: 329833630
		, digest: "sha256:5fb9b1f9520037546726359e08e77ebd267fb92a5460dc3468e79d6c85ea4c0a"
		, job: 150905452869
		, log: "2ba78aa5a446326e576ed4effc6efaeefcad506cf75a8182162f6fddf487e6a9"
		, run: 49058870287
		, upload: 16653505226});
	assert.deepEqual(Object.keys(producer.taps).sort(),["ordinary","reviewed"]);Object.values(producer.taps).forEach(v=>assert.match(v,/^[a-f0-9]{64}$/u));
	assert.deepEqual(liveSdkPositions(producer.rows),ids);
	for(const [i,r] of producer.rows.entries())
	{
		const previous=old.rows[i],expected=structuredClone(previous);expected.report=r.report;expected.roots=r.roots;
		for(const [j,stages] of r.deployments.entries())if(r.profile==="cpp")for(const s of Object.keys(stages))expected.deployments[j][s].binary=stages.installed.binary;
		assert.deepEqual(r,expected,"installed SDK or public behavior changed");
	}
	const original=JSON.parse(controlBytes);checkStockRecord(family,old,original);checkStockRecord(family,producer,apps);assert.deepEqual(apps.records,original.records);
	for(const id of ids)assert.ok(!existing.has(id),id);return ids;
}
/**
 * Authenticate the dependent SDK installation receipt and recover its verified positions.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedDependentSdks(bytes,existing)
{
	const raw=await bytes("native-dependent-signature.json");assert.equal(sha256(raw),"fc65d5540518f75c586579196a4c83f03c970d4d8877399b9cce67c0ad5112a3");
	const r=JSON.parse(raw),ids=await repairedDependentSdkCases(await bytes("native-dependent-signature-control.json"),r.producer,r.applications,existing);
	assert.deepEqual(r.positions,ids);return ids;
}

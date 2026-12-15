/** @file Distinguish the earlier stock installer control, the repaired producer, and the independent repaired installs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {perlWorkerKeys} from "./candidate-perl-worker-cells.mjs";
import {repairedPerlWorkerLane} from "./candidate-perl-worker-replay.mjs";
import {checkPerlWorkerBuilds,perlWorkerFrozenReview} from "./repaired-perl-worker-builds.mjs";
import {checkStockWorkerMatrix} from "./repaired-cpan-worker-consumers.mjs";
const dir=new URL("../../docs/evidence/package-repair-f3376a0/",import.meta.url),hash=v=>sha256(canonicalJson(v));
/**
 * Load the original CPAN worker receipts and producer references.
 */
export async function cpanWorkerReferences()
{
	const pinned=async(file,pin)=>{const raw=await readFile(new URL(file,dir));assert.equal(sha256(raw),pin);return JSON.parse(raw);};
	const oldPin="9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e",old=await pinned("../candidate-226b7fe8/perl-workers.json",oldPin),ids=perlWorkerKeys(old);
	const control=await pinned("perl-worker-install-control.json","f0e7bb66cd4ac73705898a8c280eec2c53a9717a6ad058f920104e943cdf0ae9");
	assert.deepEqual([control.scope,control.producer],["historical-stock-cpan-worker-control",oldPin]);checkStockWorkerMatrix(old,control.rows);
	const producer=await pinned("perl-worker-producer.json","924f680e5b76f4bb6c7aca9c2f04bd5aaaf37b20989484537ed5521c8de0940c");
	const review=await pinned("perl-worker-review.json",perlWorkerFrozenReview);
	checkRepairedCpanWorkerProducer(producer,old,review);
	return {old,producer,control,ids};
}
/**
 * Match the repaired CPAN worker builds to the reviewed contract.
 *
 * @param p - Recorded producer package set.
 * @param old - Original package record for the same author routes.
 * @param review - Reviewed binding input.
 */
export function checkRepairedCpanWorkerProducer(p,old,review)
{
	const lane=repairedPerlWorkerLane(49037245110,150834927138),h=p.hosted;
	assert.deepEqual([p.schemaVersion,p.scope,p.candidate,p.verifier,h.run,h.job,h.attempt],[1,"repaired-cpan-worker-producer",lane.artifactProduct,lane.verifier,lane.run,lane.job,1]);
	assert.deepEqual([hash(h.uploads),p.log],["4ea9c0c1e2d3f02832020be756941ff87103f47623e7740144e3d565a8109ff2","616be8604dfd9988e9df1b17313cea7a4e61e54d59e142daa8abcc65adddbb72"]);
	assert.deepEqual([p.inputs,p.tools,p.dependencySet,p.observation,p.packages],[old.inputs,old.tools,old.dependencySet,old.observation,old.packages]);
	for(const b of p.builds)assert.equal(b.facts,hash(p.packages));
	checkPerlWorkerBuilds(p.captures,p.builds.map(b=>({pass: b.pass,facts: p.packages})));
	for(const {builds} of p.captures)for(const b of builds)if(b.route!=="peer")assert.equal(b.binding,hashBindingIr(review));
	const traceFacts=({files,original,...rest})=>{for(const h of [files,original])assert.match(h,/^[a-f0-9]{64}$/u);return rest;};
	assert.deepEqual(p.installs.map(traceFacts),old.installs.map(traceFacts));
}
/**
 * Verify independent installations against both the repaired worker producer and control.
 *
 * @param r - Installation evidence for the selected release.
 * @param producer - Verified producer receipt.
 * @param control - Original installation results used as the comparison baseline.
 */
export function checkIndependentCpanWorkers(r,producer,control)
{
	assert.deepEqual([r.scope,r.producer],["repaired-stock-cpan-worker-installs",hash(producer)]);
	checkStockWorkerMatrix(producer,r.rows);
	// The receipt includes the complete prefix hash, including installer bookkeeping written for
	// a specific absolute prefix. Compare the actual package-native traces and application loads.
	for(const [i,row] of r.rows.entries())
	{
		const prior=control.rows[i];
		for(const k of ["configuration","mode","route","image","interpreter","frontend","feed","index","resolution","traces","cold","relocated"])
			assert.deepEqual(row[k],prior[k],row.configuration+"/"+row.mode+"/"+row.route+"/"+k);
	}
}
/**
 * Register each verified CPAN worker site without duplicating earlier credit.
 *
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedCpanWorkerInventory(raw,occupied)
{
	assert.equal(sha256(raw),"0615a166a82de7f3f37f31a270a0db34a74780a61ff9bdcef20969034a70292f");
	const {producer,control,ids}=await cpanWorkerReferences();checkIndependentCpanWorkers(JSON.parse(raw),producer,control);
	for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}

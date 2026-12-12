/** @file Authenticate the three JVM worker builds separately from the independent end-user installations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkJvmWorkerBuilds,checkJvmWorkerInputs} from "./repaired-jvm-worker-builds.mjs";
import {checkJvmWorkerCalls,checkJvmWorkerPeer} from "./candidate-jvm-worker-evidence.mjs";
import {workerSeed} from "./candidate-jvm-worker-replay.mjs";
import {checkWorkerDeliveryTrial,workerDonor} from "./candidate-jvm-worker-delivery.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Reconstruct the complete logged build comparison. This step alone earns no installed positions.
 *
 * @param previous - Earlier authenticated JVM worker JAR and Maven POM inventories.
 * @param raw - Repaired authenticated build receipt.
 */
export function repairedJvmWorkerBuildReceipt(previous,raw)
{
	assert.equal(sha256(previous),workerDonor);assert.equal(sha256(raw),"2d21fdd7477f8bc9a4527cc5768ca84155dd355e1831ff66bdab95f5eeee60a5");
	const old=JSON.parse(previous),r=JSON.parse(raw);checkJvmWorkerInputs(r.inputs);checkJvmWorkerPeer(r.packs);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.log],[1,"repaired-java-kotlin-worker-builds","f3376a057d6bef9e0a88ea157d7e21c4245dfcf9","d9f4c1b1eb38ca596e9c71f14b56d2ab4497c7b6",49015229304,150763652839,1,"6e32c171d5861f55cce7b37b5d684a83e8896353689753a97534a4e7992e8611"]);
	assert.deepEqual([r.authors,r.sources,r.packs,r.calls],[old.authors,old.sources,old.packs,old.calls]);
	for(const route of ["ordinary","reviewed"])checkJvmWorkerCalls(r.calls[route],route,r.packs,r.sources);
	const trials=r.passes.map(({pass,digest,tap,builds})=>{
		const t={pass,tap,builds,facts: {packs: r.packs,observations: r.calls}};assert.equal(hash(t),digest);return t;
	});checkJvmWorkerBuilds(trials);
	assert.equal(hash({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,inputs: r.inputs,sources: r.sources,locked: workerSeed,trials}),r.comparison);
	return r;
}
/**
 * Check every resolution, compiled application, launch order and moved output against the earlier delivery.
 *
 * @param earlier - Authenticated original standalone application run.
 * @param parent - Verified earlier or repaired three-package inventory.
 * @param data - Independent installations of that particular set of packages.
 * @param repair - Distinguish repaired and earlier receipts, even for identical archive bytes.
 */
export function checkJvmWorkerInstalls(earlier,parent,data,repair)
{
	assert.equal(sha256(earlier),"535e822b312448b9c26bd53089a380be2cac3989fac08dac449395a96b8b8e66");
	const old=JSON.parse(earlier).report;
	assert.deepEqual([data.schemaVersion,data.scope,data.candidate,data.donor],[1,(repair?"repaired":"historical")+"-stock-jvm-worker-applications",parent.candidate,hash(parent)]);
	assert.match(data.verifier,/^[a-f0-9]{40}$/u);assert.deepEqual([data.inputs,data.sites,data.tools],[old.inputs,old.sites,old.tools]);
	assert.deepEqual(Object.keys(data.groups).sort(),["ordinary","reviewed"]);
	for(const r of ["ordinary","reviewed"])
	{
		const pair=data.groups[r];assert.deepEqual(pair.map(t=>t.pass),["first","second"]);
		for(const [i,t] of pair.entries())
		{
			checkWorkerDeliveryTrial(t,t.pass,parent.packs,r);
			assert.deepEqual(t.semantic,old.groups[r][i].semantic);
		}
	}
}

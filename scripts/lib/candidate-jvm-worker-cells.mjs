/** @file Admit only the four executed nominal-object positions from each installed Java/Kotlin author pair. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {checkJvmWorkerCalls,checkJvmWorkerPeer,jvmWorkerRoutes,workerPositions} from "./candidate-jvm-worker-evidence.mjs";
import {workerSeed} from "./candidate-jvm-worker-replay.mjs";
const name="jvm-workers",hash=v=>sha256(canonicalJson(v)),verifier="17f2e5c03cc98b0b85517e5f79acc3c74e3cef90";
/**
 * Register verified positions for JVM worker object crossings.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmWorkerCells(exact,ledger,read)
{
	const pin=ledger.jvmWorkers;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.scope,r.schemaVersion],[candidate,candidate,verifier,"installed-java-kotlin-worker-objects",1]);
	assert.deepEqual(r.hosted,pin.hosted);
	assert.equal(hash(r.hosted),"a86645c325aead9314edea8e90eb07a6733c8d89fdaf200337e3265a4d378598");
	assert.equal(hash(r.authors),"94eeaea676a4a34a3cca8c20ad26bd8f7af3df62f7044f7bfd53bf700c7f8b3f");
	assert.equal(hash(r.inputs),"f916f993b5906b043dfd782d6d345b8a7dcd9813dc6b8830838ace7117b09a1c");
	assert.deepEqual(r.sources,Object.fromEntries(["Installed.java","InstalledKtClient.kt"].map(k=>[k,r.inputs["tests/fixtures/jvm-host-workers/"+k]])));
	checkJvmWorkerPeer(r.packs);const keys=[];
	for(const route of jvmWorkerRoutes)
	{
		const p=r.packs[route];assert.equal(p.tree,r.authors[route].tree);assert.deepEqual(p.contract,{box: "host:meter.Box",callback: "bridge:Retained_host3_Box_to_host3_Box",positions: workerPositions});
		if(route==="peer")continue;
		checkJvmWorkerCalls(r.calls[route],route,r.packs,r.sources);
		for(const host of ["java","kotlin"])for(const pos of workerPositions)keys.push([host,"host-object",route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
	}
	assert.deepEqual(r.passes.map(t=>t.pass),["first","second"]);assert.notEqual(r.passes[0].tap,r.passes[1].tap);
	const trials=r.passes.map(({pass,digest,tap})=>{const t={pass,facts: {packs: r.packs,observations: r.calls},tap};assert.equal(hash(t),digest);return t;});
	assert.equal(r.comparison,pin.comparison);assert.equal(r.comparison,"c82242f4836b0964f801b2d2f48fc0b4b8d91cf144b8b03fa9dc6ed8e01b2c6a");
	assert.equal(hash({schemaVersion: 1,candidate,verifier,inputs: r.inputs,sources: r.sources,locked: workerSeed,trials}),r.comparison);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}

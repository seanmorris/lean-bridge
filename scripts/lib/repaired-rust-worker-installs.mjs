/** @file Only a freshly compiled Cargo client against each exact repaired release can qualify stock worker positions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reconcileRustWorkerTrials} from "./candidate-rust-worker-cells.mjs";
import {objectWorkerPositions} from "./candidate-object-worker-positions.mjs";
import {checkRustWorkerBuilds} from "./repaired-rust-worker-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedRustWorkerProducer} from "./repaired-rust-worker-origin.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Admit only the repaired hosted archive and the independently executed, byte-pinned Cargo receipt.
 *
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedRustWorkerInventory(raw,occupied)
{
	assert.equal(sha256(raw),"40fd3f0b1e93a4cc8655d1a31c1e6f89426e33ab4d17f38b62671c78e9e11055");const r=JSON.parse(raw);
	assert.deepEqual(r.hosted,{artifact: 16639869879,attempt: 1,bytes: 51666816,job: 150807628255,run: 49028810635,zip: "sha256:b2e121e73a07119dcf81cddffb5a172937d9a4ca7e9e63fbe1b9096be776d05b"});
	assert.equal(r.log,"6e77435d85696dc953b8d5941adf700c1b80dab37f17c4d5193522c4df958d90");
	const ids=await repairedRustWorkerPositions(r);for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
/**
 * Identify the positions exercised by the repaired Rust worker.
 *
 * @param r - Installation evidence for the selected release.
 */
export async function repairedRustWorkerPositions(r)
{
	const {candidate,verifier,client,tools,inputs,semantic,captures,extraConsumers,hosted}=r;
	assert.deepEqual([r.schemaVersion,r.scope,candidate,verifier,hosted.attempt],[1,"reinstalled-repaired-rust-workers",workshopPackageProduct,repairedRustWorkerProducer,1]);
	assert.ok([hosted.run,hosted.job,hosted.artifact,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0)&&hosted.bytes<=112*2**20);
	assert.match(hosted.zip,/^sha256:[a-f0-9]{64}$/u);assert.match(r.log,/^[a-f0-9]{64}$/u);
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/rust-workers.json",import.meta.url));assert.equal(sha256(raw),"7efd850090fefd7c3be575bc83c562d7b6b788a2cf9a3773ff6f9522990d8384");const old=JSON.parse(raw);
	assert.equal(client,old.client);assert.deepEqual(inputs,{...old.inputs,"tests/helpers/native-effect-consumers.mjs": "3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"});
	const crates=reconcileRustWorkerTrials(r);checkRustWorkerBuilds(captures,semantic.releases);
	assert.deepEqual(Object.keys(extraConsumers).sort(),["ordinary","reviewed"]);
	for(const route of ["ordinary","reviewed","peer"])
	{
		const prior=old.semantic.releases[route],fresh=semantic.releases[route];
		for(const k of ["source","binding","publicIr","reviewed","workers"])assert.deepEqual(fresh[k],prior[k]);
		assert.deepEqual(fresh.api.signatures,prior.api.signatures);
		if(route==="peer")continue;
		const e=extraConsumers[route],expected=semantic.observations[route];assert.match(e.binary,/^[a-f0-9]{64}$/u);
		assert.deepEqual(e.evidence,expected);
		const historical=old.semantic.observations[route];for(const k of ["input","domain","manifest","cold","relocated"])assert.equal(e.evidence[k],historical[k]);
	}
	assert.equal(hash({schemaVersion: 1,scope: "repaired-installed-rust-worker-crates",candidate,verifier,inputs,tools,client,builds: r.passes.map(p=>p.semantic),crates,captures}),r.comparison);
	return objectWorkerPositions("rust");
}

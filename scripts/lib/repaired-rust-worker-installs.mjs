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
export async function repairedRustWorkerPositions(r)
{
	const {candidate,verifier,client,tools,inputs,semantic,captures,extraConsumers,hosted}=r;
	assert.deepEqual([r.schemaVersion,r.scope,candidate,verifier,hosted.attempt],[1,"reinstalled-repaired-rust-workers",workshopPackageProduct,repairedRustWorkerProducer,1]);
	assert.ok([hosted.run,hosted.job,hosted.artifact,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0)&&hosted.bytes<=112*2**20);
	assert.match(hosted.zip,/^sha256:[a-f0-9]{64}$/u);assert.match(r.log,/^[a-f0-9]{64}$/u);
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/rust-workers.json",import.meta.url));assert.equal(sha256(raw),"7efd850090fefd7c3be575bc83c562d7b6b788a2cf9a3773ff6f9522990d8384");const old=JSON.parse(raw);
	assert.equal(client,old.client);assert.deepEqual(inputs,{...old.inputs,"tests/helpers/native-effect-consumers.mjs":"3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"});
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
	assert.equal(hash({schemaVersion:1,scope:"repaired-installed-rust-worker-crates",candidate,verifier,inputs,tools,client,builds:r.passes.map(p=>p.semantic),crates,captures}),r.comparison);
	return objectWorkerPositions("rust");
}

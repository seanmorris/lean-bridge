/** @file Pin the original product, shared engine, independent callback suites and their individual uploads. */
import assert from "node:assert/strict";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {checkedNamedContracts} from "./successor-npm-checked-contract.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const checkedNpmProducer="3e555640ada4e9cc3349a7a612aa45e1a0f31bd7";
export const checkedNpmRun=48953127641,checkedNpmJob=150564799181;
export const checkedRegistration="Both original tests registered; no acceptance calls ran. Read 2575143 bytes in 20 pinned source-history files.";
/**
 * Match the requested suite to its own qualification and upload steps in the shared job.
 *
 * @param suite - Subtype or checked-record callback fixture.
 * @param run - Original first-attempt run.
 * @param job - Single hosted job.
 * @param repair - Require the first repaired callback producer.
 */
export function checkedNpmLane(suite,run,job,repair=false)
{
	assert.ok(Object.hasOwn(checkedNamedContracts,suite));assert.deepEqual([run,job],repair?[48974004370,150631091536]:[checkedNpmRun,checkedNpmJob]);
	return {
		run,job
		, verifier: repair?"07813b325078ede4031d05f92226ef8840b0b5c9":checkedNpmProducer
		, artifactProduct: repair?workshopPackageProduct:successorNpmProduct
		, only: "npm-"+suite
		, tag: repair?"repaired-npm-checked":"unified-npm-checked"
		, workflow: "successor-npm-fields.yml"
		, title: repair?"Install repaired checked callbacks across five npm hosts":"Installed successor checked callbacks in five npm hosts"
		, independentSuite: true
		, maxMiB: 100
		, setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public callback callers","Build the locked engine and shared Wasm runtime once"]
		, execution: "Qualify "+suite+" from installed npm packages"
		, uploadStep: "Retain "+suite+" builds and public-name calls"};
}

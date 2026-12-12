/** @file Pin the original product, shared engine, independent callback suites and their individual uploads. */
import assert from "node:assert/strict";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {checkedNamedContracts} from "./successor-npm-checked-contract.mjs";

export const checkedNpmProducer="3e555640ada4e9cc3349a7a612aa45e1a0f31bd7";
export const checkedNpmRun=48953127641,checkedNpmJob=150564799181;
export const checkedRegistration="Both original tests registered; no acceptance calls ran. Read 2575143 bytes in 20 pinned source-history files.";
/**
 * Match the requested suite to its own qualification and upload steps in the shared job.
 *
 * @param suite - Subtype or checked-record callback fixture.
 * @param run - Original first-attempt run.
 * @param job - Single hosted job.
 */
export function checkedNpmLane(suite,run,job)
{
	assert.ok(Object.hasOwn(checkedNamedContracts,suite));assert.deepEqual([run,job],[checkedNpmRun,checkedNpmJob]);
	return {run,job,verifier: checkedNpmProducer,artifactProduct: successorNpmProduct,only: "npm-"+suite,tag: "unified-npm-checked",workflow: "successor-npm-fields.yml",title: "Installed successor checked callbacks in five npm hosts",independentSuite: true,maxMiB: 100,setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public callback callers","Build the locked engine and shared Wasm runtime once"],execution: "Qualify "+suite+" from installed npm packages",uploadStep: "Retain "+suite+" builds and public-name calls"};
}

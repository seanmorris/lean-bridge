/** @file Select only a successful independent original upload in the fixed record/proof workflow. */
import assert from "node:assert/strict";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";

export const recordProducer="acd0cc1f5279d291effc7dec3dfe3f84a85c5df4",recordSuites=["nested-records","direct-proof"];
/**
 * Bind a public contract to its actual job steps and immutable producer.
 *
 * @param suite - Original record contract.
 * @param run - GitHub workflow run.
 * @param job - Sole first-attempt job.
 */
export function recordLane(suite,run,job)
{
	assert.ok(recordSuites.includes(suite));assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {run,job,verifier: recordProducer,artifactProduct: successorNpmProduct,only: "npm-"+suite,tag: "unified-npm-records",workflow: "successor-npm-fields.yml",title: "Installed successor nested records and direct proofs in five npm hosts",independentSuite: true,maxMiB: 96,setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public record callers","Build the locked engine and shared Wasm runtime once"],execution: "Qualify "+suite+" from installed npm packages",uploadStep: "Retain "+suite+" builds and public-name calls"};
}

/** @file Select only a successful independent original upload in the fixed record/proof workflow. */
import assert from "node:assert/strict";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const recordProducer="acd0cc1f5279d291effc7dec3dfe3f84a85c5df4",recordSuites=["nested-records","direct-proof"];
export const repairedRecordProducer="99251dcaef9181c09b100582b63faa5684f32021";
/**
 * Bind a public contract to its actual job steps and immutable producer.
 *
 * @param suite - Original record contract.
 * @param run - GitHub workflow run.
 * @param job - Sole first-attempt job.
 * @param [repair] - Select the separately pinned producer and require a fully successful release run.
 */
export function recordLane(suite,run,job,repair=false)
{
	assert.ok(recordSuites.includes(suite));assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {run,job,verifier: repair?repairedRecordProducer:recordProducer,artifactProduct: repair?workshopPackageProduct:successorNpmProduct,only: "npm-"+suite,tag: (repair?"repaired":"unified")+"-npm-records",workflow: "successor-npm-fields.yml",title: repair?"Install repaired nested records and direct proofs in five npm hosts":"Installed successor nested records and direct proofs in five npm hosts",independentSuite: true,...repair?{requireSuccess: true,requireAllUploads: true}:{},maxMiB: 96,setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public record callers","Build the locked engine and shared Wasm runtime once"],execution: "Qualify "+suite+" from installed npm packages",uploadStep: "Retain "+suite+" builds and public-name calls"};
}

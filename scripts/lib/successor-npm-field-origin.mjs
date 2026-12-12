/** @file Identify the five independently retained successor field suites without consulting an uploaded claim. */
import assert from "node:assert/strict";
import {fieldPackages,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const npmFieldProducer="9d27a6ceaabae7b2ec1141e9471c803d46f2a2d5";
export const repairedFieldProducer="5f735289c26d977eec6be068b822a894cebd7c1a";
/**
 * Bind the selected public field package to its build and upload steps.
 *
 * @param pkg - Public component requested by the application.
 * @param run - Original Actions run.
 * @param job - Sole job on the first run attempt.
 * @param [repair] - Select the first job building fields on the repaired release.
 */
export function npmFieldLane(pkg,run,job,repair=false)
{
	assert.ok(Object.hasOwn(fieldPackages,pkg));assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	if(repair)assert.deepEqual([run,job],[48967258329,150609761689]);
	return {
		run
		, job
		, tag: repair?"repaired-npm-fields":"unified-npm-fields"
		, only: "npm-"+pkg
		, verifier: repair?repairedFieldProducer:npmFieldProducer
		, artifactProduct: repair?workshopPackageProduct:successorNpmProduct
		, independentSuite: true
		, workflow: "successor-npm-fields.yml"
		, title: repair?"Install repaired collection fields across five npm hosts":"Installed successor collection fields in five npm hosts"
		, setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public field callers","Build the locked engine and shared Wasm runtime once"]
		, execution: "Qualify "+pkg+" from installed npm packages"
		, uploadStep: "Retain "+pkg+" builds and public-name calls"
		, maxMiB: 64
	};
}

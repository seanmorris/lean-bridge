/** @file Identify the five independently retained successor field suites without consulting an uploaded claim. */
import assert from "node:assert/strict";
import {fieldPackages,successorNpmProduct} from "./candidate-npm-corpus.mjs";

export const npmFieldProducer="9d27a6ceaabae7b2ec1141e9471c803d46f2a2d5";
/**
 * Bind the selected public field package to its build and upload steps.
 *
 * @param pkg - Public component requested by the application.
 * @param run - Original Actions run.
 * @param job - Sole job on the first run attempt.
 */
export function npmFieldLane(pkg,run,job)
{
	assert.ok(Object.hasOwn(fieldPackages,pkg));assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {
		run
		, job
		, tag: "unified-npm-fields"
		, only: "npm-"+pkg
		, verifier: npmFieldProducer
		, artifactProduct: successorNpmProduct
		, independentSuite: true
		, workflow: "successor-npm-fields.yml"
		, title: "Installed successor collection fields in five npm hosts"
		, setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public field callers","Build the locked engine and shared Wasm runtime once"]
		, execution: "Qualify "+pkg+" from installed npm packages"
		, uploadStep: "Retain "+pkg+" builds and public-name calls"
		, maxMiB: 64
	};
}

/** @file Bind a successful npm suite to the exact revision, job, step, upload and shared engine. */
import assert from "node:assert/strict";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {checkInstalledSuiteOrigin,installedArtifactName} from "./candidate-installed-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const npmSignatureProducer="b94678f8045d5e99aad1cf7cbd5143dbf757d74f";
export const repairedSignatureProducer="277daab3b746ac00809db8d36fd4ec015536eb17";
export const repairedSignatureJob=[48986969136,150672569161];
export const npmSignatureSuites=["host-null","optional-parameter","direct-dependent","fin-callbacks","specializations"];

/**
 * A red sibling does not invalidate a complete suite, and a green sibling cannot substitute for it.
 *
 * @param suite - One of the five independently executed suites.
 * @param runId - Original GitHub Actions workflow run.
 * @param jobId - Single hosted producer in the run's first attempt.
 * @param repair - Select the repaired product and its separate immutable qualification tag.
 */
export function signatureLane(suite,runId,jobId,repair=false)
{
	assert.ok(npmSignatureSuites.includes(suite));
	assert.ok([runId,jobId].every(n=>Number.isSafeInteger(n)&&n>0));
	if(repair)assert.deepEqual([runId,jobId],repairedSignatureJob,"Wrong original repaired npm signatures job");
	return {
		only: suite
		, artifactProduct: repair?workshopPackageProduct:successorNpmProduct
		, independentSuite: true
		, requireSuccess: repair
		, verifier: repair?repairedSignatureProducer:npmSignatureProducer
		, tag: (repair?"repaired":"unified")+"-npm-signatures"
		, title: repair?"Five repaired npm signature and value suites":"Five independent npm signature and value suites"
		, setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check all five source fixtures","Build the locked engine and shared Wasm runtime once"]
		, workflow: "candidate-successor-npm-signatures.yml",maxMiB: 100
		, run: runId,job: jobId,execution: "Qualify "+suite
		, uploadStep: "Retain "+suite+" handoffs and installed callers"
	};
}

/**
 * Match a unique upload to the named suite even when the run contains multiple artifacts.
 *
 * @param lane - Pinned verifier, product and suite identities.
 * @param run - GitHub's terminal run metadata.
 * @param job - The original attempt's job and step outcomes.
 * @param page - All artifacts retained by this run.
 */
export function signatureArtifact(lane,run,job,page)
{
	assert.equal(page.total_count,page.artifacts.length);
	assert.ok(page.total_count>0&&page.total_count<=npmSignatureSuites.length);
	if(lane.requireSuccess)assert.equal(page.total_count,npmSignatureSuites.length);
	const names=page.artifacts.map(a=>a.name);
	assert.equal(new Set(names).size,names.length);
	assert.ok(names.every(n=>npmSignatureSuites.some(s=>n===installedArtifactName(lane,s))));
	const selected=page.artifacts.filter(a=>a.name===installedArtifactName(lane,lane.only));
	assert.equal(selected.length,1);checkInstalledSuiteOrigin(lane,lane.only,run,job,selected[0]);
	return selected[0];
}

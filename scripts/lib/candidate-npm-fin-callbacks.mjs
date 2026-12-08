/** @file Public npm boundaries for bounded Lean values, including replies supplied by the application. */
import assert from "node:assert/strict";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {validateBindingIr} from "../../src/binding-ir/contract.mjs";
import {reviewedCallbackFinReview,reviewedCallbackFinArities,reviewedCallbackFinExports} from "../../tests/helpers/reviewed-callback-fin-fixture.mjs";
import {dependentBrowsers,dependentPaths} from "./candidate-dependent-contract.mjs";

export const finPackage="reviewedcallbacks",finFixture="tests/fixtures/onboarding/reviewed-callback-fin";
export const finPositions=["parameter","result","callback-parameter","callback-result"];
export const finOutcome={
	seen: ["0","1","2"]
	, values: ["1","2","0"]
	, refused: ["-1","3",String(1n<<200n)]
	, recovered: ["2","0","2","0","2","0"]
	, visits: ["0","1","2","3","4"]
	, sum: "10"
	, scaled: ["0","27"]
	, counts: ["8","9","0","8","4"]
};

/**
 * Select the complete R2 contract; its bare bounded callback reply is an npm capability.
 *
 * @param route - Ordinary Lean exports or independently reviewed binding.
 */
export function finSelection(route)
{
	assert.ok(dependentPaths.includes(route));const reviewed=route==="reviewed-ir";
	return {reviewed,expected: reviewedCallbackFinReview({hostReply: true}),configuration: {schemaVersion: 1,modules: ["ReviewedCallbacks"],...reviewed?{}:{exports: [...reviewedCallbackFinExports,"ReviewedCallbacks.three"],arities: reviewedCallbackFinArities}}};
}

/**
 * Compare the independent R2 review to the actual binding, not the caller's report.
 *
 * @param ir - Binding read from the original component archive.
 * @param ts - Public declarations from the same archive.
 */
export function finContract(ir,ts)
{
	validateBindingIr(ir);assert.equal(reviewedContractDifference(finSelection("reviewed-ir").expected,ir),null);
	const d=ir.declarations.find(x=>x.id==="lean:ReviewedCallbacks.three"),cb=ir.types.find(x=>x.id===d.parameters[0].type.id);
	const f={kind: "fin",bound: "3"},ext=x=>x.source.extensions["lean-lang.org/refinements"];
	assert.deepEqual(ext(d),{parameters: [null,f],result: f});assert.deepEqual(ext(cb),{parameters: [f],result: f});
	assert.equal(d.parameters[0].ownership,"borrow");assert.equal(cb.kind,"callback");
	for(const name of ["three","scaler","counter","visit"]) assert.match(ts,new RegExp("export declare function "+name+"\\(","u"));
	return {positions: [...finPositions],declaration: d.id,callback: cb.id,bound: "3"};
}

/**
 * Require the execution to be in the requested realm with the complete public observations.
 *
 * @param observed - A single browser execution.
 * @param profile - Expected realm and application type.
 */
export function checkFinBrowserResult(observed,profile)
{
	assert.ok(dependentBrowsers.includes(profile));assert.match(observed.hostVersion,/^\d+\.\d+/u);
	assert.deepEqual(observed,{schemaVersion: 1,profile,module: finPackage,realm: profile==="browser-worker"?"dedicated-worker":"window",results: finOutcome,hostVersion: observed.hostVersion});
}

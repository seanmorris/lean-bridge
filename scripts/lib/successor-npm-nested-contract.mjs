/** @file Keep full and result-only checked-record packages distinct, even when their names match. */
import assert from "node:assert/strict";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {nestedCheckedRecordNpmExpected,nestedCheckedRecordNpmPositions,nestedCheckedRecordNpmSelection} from "../../tests/helpers/nested-checked-record-npm-fixture.mjs";

export const nestedPackage="nestedcheckedrecords",nestedSuites=["nested-full","nested-result-only"];
/**
 * Select the independent author/API contract. Do not infer input positions from a result-only package.
 *
 * @param suite - Explicit full or result-only selection.
 * @param path - Ordinary or reviewed author source.
 */
export function nestedNamedSelection(suite,path)
{
	assert.ok(nestedSuites.includes(suite));assert.ok(["ordinary-source","reviewed-ir"].includes(path));
	const mode=suite.slice("nested-".length),route=(path==="ordinary-source"?"ordinary-":"reviewed-")+mode;
	return {route,mode,outcome: nestedCheckedRecordNpmExpected(route),positions: nestedCheckedRecordNpmPositions[mode]};
}
/**
 * Compare the complete independent contract with the IR actually shipped in the requested archive.
 *
 * @param suite - Selected package mode.
 * @param path - Author route.
 * @param ir - IR read from the installed component.
 */
export function nestedNamedSites(suite,path,ir)
{
	const {route,positions}=nestedNamedSelection(suite,path);
	assert.equal(reviewedContractDifference(nestedCheckedRecordNpmSelection(route).expected,ir),null);
	return positions;
}

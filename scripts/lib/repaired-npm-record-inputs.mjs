/** @file Bind the repaired record producer to the original complete Lean author fixture, its build script and actual test selections. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const definition={
	"direct-proof": ["23a5865e2e156e44d3e9bac5f553e68494990011f8acfa253b49de3bbaa7fcd1","tests/fixtures/onboarding/direct-proof-erasure","scripts/run-direct-proof-erasure-npm-ci.sh","tests/direct-proof-erasure-npm-installed.test.mjs"]
	, "nested-records": ["828f6cdfd9df343f55f55c6ec730f3999d867f5e0111b0a90457c2c8a9b77ce0","tests/fixtures/onboarding/nested-checked-records","scripts/run-nested-checked-record-browser-ci.sh","tests/helpers/nested-checked-record-npm-installed-tests.mjs","tests/nested-checked-record-browser.test.mjs","tests/nested-checked-record-browser-controls.test.mjs"]
};
export const recordBuildFingerprints=Object.freeze(Object.fromEntries(Object.entries(definition).map(([suite,[digest]])=>[suite,digest])));
/**
 * Recompute the author-tree and test-program identities independently of the eventual upload.
 *
 * @param suite - Installed nested-record or erased-proof contract.
 * @param object - Read the git tree or blob ID in the clean product checkout.
 */
export function checkRecordBuildInputs(suite,object)
{
	assert.ok(Object.hasOwn(definition,suite));const [expected,...paths]=definition[suite];
	const measured=sha256(canonicalJson(Object.fromEntries(paths.map(p=>[p,object(p)]))));
	assert.equal(measured,expected,suite+" original author and integration test inputs");return measured;
}

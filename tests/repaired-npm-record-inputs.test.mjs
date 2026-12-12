/** @file A changed author or test selection cannot use a passing public caller from a different record release. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkRecordBuildInputs} from "../scripts/lib/repaired-npm-record-inputs.mjs";
// Git tree and blob IDs from the earlier accepted c601940 product.
const ids={
	"tests/fixtures/onboarding/direct-proof-erasure": "c30c2355b390b0c3990e7c7558999494686a80f1"
	, "scripts/run-direct-proof-erasure-npm-ci.sh": "c4c3ce0deabc8577d4326d5bc91f5cf8e5011aac"
	, "tests/direct-proof-erasure-npm-installed.test.mjs": "7064c2b58f6d5a2676a13c2aedff4cacbed5e863"
	, "tests/fixtures/onboarding/nested-checked-records": "78746c24643df1dbe045f5d3b3c8c40ad53a8c57"
	, "scripts/run-nested-checked-record-browser-ci.sh": "c54e9d322a54706b77e227ef82638efccf14cb43"
	, "tests/helpers/nested-checked-record-npm-installed-tests.mjs": "99b4e2b34e79066996fe0dea000c21c9aaed729a"
	, "tests/nested-checked-record-browser.test.mjs": "6887d3b9b95a80471c42ee13cb720571edfec3dd"
	, "tests/nested-checked-record-browser-controls.test.mjs": "c568f40852063b41c77fd7cae68b361e943abe66"
};
for(const suite of ["direct-proof","nested-records"])test(suite+" binds every earlier author and producer input",()=>{
	const used=[];checkRecordBuildInputs(suite,p=>{used.push(p);return ids[p];});
	assert.equal(used.length,suite==="direct-proof"?3:5);
	for(const changed of used)assert.throws(()=>checkRecordBuildInputs(suite,p=>p===changed?"f".repeat(40):ids[p]));
});

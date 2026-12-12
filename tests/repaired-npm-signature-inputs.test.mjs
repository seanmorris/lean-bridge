/** @file Derived package type support needs the real value/checker and both independently authored sources. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {signatureInputs,signatureReceiptInputs} from "../scripts/lib/repaired-npm-signature-inputs.mjs";
test("the five npm signature preflights match the actual accepted author trees and callers",()=>{
	const bytes=readFileSync(new URL("../docs/evidence/successor-c601940/npm-signatures-hosted.json",import.meta.url));
	assert.equal(sha256(bytes),"1f10e0a4808b33c622a80b6e813966d9eff8c7253939a35468274d397ca1d6f8");
	const {suites}=JSON.parse(bytes);assert.deepEqual(Object.keys(suites).sort(),Object.keys(signatureInputs).sort());
	for(const [suite,r] of Object.entries(suites))
	{
		assert.equal(signatureReceiptInputs(suite,r),signatureInputs[suite]);
		const wrong=structuredClone(r);if(wrong.rows)wrong.rows.reverse();else wrong.caller=wrong.test;
		assert.throws(()=>signatureReceiptInputs(suite,wrong));
	}
});

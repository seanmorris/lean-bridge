/** @file Historical author trees and actual public callers for five distinct npm signature suites. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const signatureInputs={
	"direct-dependent": "a21e2566fc014b627ea88b32c98d32f010c39a3b1eac6589fa40745e422fc0e7"
	, "fin-callbacks": "e7b8dbed0364bcb2870a63f9d7af7860fa2e2e454ce2ec4c2fad41ffe34f3021"
	, "host-null": "5ce4ecb5ade51dc55798cd02b95b36a4f112bdefaee7efd31915f2f5c3628409"
	, "optional-parameter": "3071c6c2c321b28f35c26acd61635678f9e28ae0328ef57e91db632fd3c76869"
	, specializations: "756ca1b993b6cd6bef44dc6dbcc9c54ce7ebc0d4b5a2f77a775b1b4c9fa74f4c"
};
/**
 * Refuse to qualify a different program merely because its suite name matches.
 *
 * @param suite - Named npm qualification.
 * @param inputs - Source/consumer set reconstructed from the product or its installed receipt.
 */
export function checkSignatureInputs(suite,inputs)
{
	assert.ok(Object.hasOwn(signatureInputs,suite));const digest=sha256(canonicalJson(inputs));assert.equal(digest,signatureInputs[suite],suite+" input mismatch");return digest;
}
/**
 * Recover inputs from the original release comparison, including both independently built Lean trees.
 *
 * @param suite - Original suite name.
 * @param r - Authenticated installed corpus receipt.
 */
export function signatureReceiptInputs(suite,r)
{
	return checkSignatureInputs(suite,r.rows?{sources: r.sources,source: r.rows[0].source,typed: r.rows[0].typed.sourceSha256,extra: r.rows[0].nodeSource??null,trees: r.rows.map(x=>x.sourceTree)}:{test: r.test,caller: r.caller,checker: r.checker??null});
}

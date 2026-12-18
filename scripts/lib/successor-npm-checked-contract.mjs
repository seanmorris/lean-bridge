/** @file Keep the original checked-callback outcomes distinct from the proof-erasure witness. */
import assert from "node:assert/strict";

export const intervalKeys={argument: ["hi","lo"],result: ["hi","lo"],entries: 1,replyWidth: "7",rejected: true,recovery: "0"};
export const checkedNamedContracts={
	"callback-subtype": ["callbacksubtypes","checkCallbackSubtypes",{checks: 18,rejections: 7,callbackCalls: 3}]
	, "callback-checked-record": ["callbackcheckedrecords","checkRecordAndProof",{checks: 26,rejections: 12,callbackCalls: 5,proof: intervalKeys}]
};
/**
 * Preserve the product's original calls verbatim. Only the proof-backed record gets a second caller.
 *
 * @param suite - Selected public callback suite.
 * @param original - Original JavaScript module from the product commit.
 * @param proof - Additional checked Interval probe from the verifier, or null for the scalar Subtype.
 */
export function checkedNamedSource(suite,original,proof)
{
	assert.ok(Object.hasOwn(checkedNamedContracts,suite));
	if(suite==="callback-subtype")
	{assert.equal(proof,null);assert.ok(original.includes("export const checkCallbackSubtypes = api =>"));return original;}
	assert.ok(original.includes('deep(value, interval(1n, 3n), "host argument projects the proof-backed interval")'));
	assert.ok(proof.includes("export function checkIntervalProof(api)"));
	return original+"\n"+proof+"\nexport const checkRecordAndProof = api => ({...checkCallbackCheckedRecords(api),proof:checkIntervalProof(api)});\n";
}

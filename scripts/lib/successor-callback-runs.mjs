/** @file Immutable workflow identities for native callback archive reconciliation. */
import assert from "node:assert/strict";
/**
 * Select one authenticated producer without accepting arbitrary runs or product revisions.
 *
 * @param mode - Omit to reproduce the historical run; --unified selects the common package candidate.
 */
export function callbackRun(mode)
{
	assert.ok(mode===undefined||mode==="--unified","Unexpected callback run selector");
	return mode===undefined
		? {runId: 48861555942,verifier: "adb74a3342a2463652343b7e01328eb324138005",product: "626b0b4db7f6669e33599e392d447527f08a2cb6",prefix: "ci/vo1224-successor-callback-sdk/"}
		: {runId: 48879891829,verifier: "53faba7033ff8b26b59300fd716846db815aa5d5",product: "c601940973e36c37c08b118f29538180f435b2ae",prefix: "ci/vo1224-unified-callback-sdk/"};
}

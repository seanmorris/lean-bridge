/** @file Immutable workflow identities for native callback archive reconciliation. */
import assert from "node:assert/strict";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedCallbackJobs={
	"c-callables": 150629466541,"cpp-callables": 150629466823
	, "cpp-structured-callables": 150629466869
	, "c-structured-callables": 150629466982
};
/**
 * Select one authenticated producer without accepting arbitrary runs or product revisions.
 *
 * @param mode - Omit for the historical run; --unified and --repair select distinct products.
 */
export function callbackRun(mode)
{
	if(mode==="--repair")return {runId: 48973497496,verifier: "15b8ea7ec377eec2a51c3fd0558326d5ad773c00",product: workshopPackageProduct,prefix: "ci/vo1224-repaired-callback-sdk/"};
	assert.ok(mode===undefined||mode==="--unified","Unexpected callback run selector");
	return mode===undefined
		? {runId: 48861555942,verifier: "adb74a3342a2463652343b7e01328eb324138005",product: "626b0b4db7f6669e33599e392d447527f08a2cb6",prefix: "ci/vo1224-successor-callback-sdk/"}
		: {runId: 48879891829,verifier: "53faba7033ff8b26b59300fd716846db815aa5d5",product: "c601940973e36c37c08b118f29538180f435b2ae",prefix: "ci/vo1224-unified-callback-sdk/"};
}

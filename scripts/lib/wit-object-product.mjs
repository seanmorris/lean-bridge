/** @file Keep the frozen Workshop handoff distinct from the unified successor. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const workshopSuccessor="c601940973e36c37c08b118f29538180f435b2ae";
/**
 * Select an explicit, pinned product; never infer it from whatever is checked out.
 *
 * @param mode - Omit for the original candidate; explicitly select the successor or repair.
 */
export function workshopProduct(mode)
{
	assert.ok(mode===undefined||mode==="--successor"||mode==="--repair","Unknown WIT object product");
	return mode==="--repair"?workshopPackageProduct:mode?workshopSuccessor:corpusCandidate;
}

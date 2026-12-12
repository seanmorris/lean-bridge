/** @file Keep the frozen Workshop handoff distinct from the unified successor. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const workshopSuccessor="c601940973e36c37c08b118f29538180f435b2ae";
/**
 * Select an explicit, pinned product; never infer it from whatever is checked out.
 *
 * @param mode - Omitted for frozen verification; --successor for the unified product.
 */
export function workshopProduct(mode)
{
	assert.ok(mode===undefined||mode==="--successor","Expected --successor or no mode");
	return mode?workshopSuccessor:corpusCandidate;
}

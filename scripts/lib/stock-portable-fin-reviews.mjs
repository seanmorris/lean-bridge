/** @file Historical submitted review, not a contract inferred from the compiler under test. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";

/**
 * Read the reviewed portable Fin binding model.
 *
 * @param suite - Selected application or signature suite.
 */
export async function stockPortableFinReview(suite)
{
	const lane=finReplayLane(suite),folder=suite==="language-fin"?"candidate-fin-consumers":"candidate-option-fin-consumers";
	const bytes=await readFile(new URL("../../tests/fixtures/"+folder+"/submitted.binding-ir.json",import.meta.url));
	assert.equal(sha256(bytes),lane.reviewSha);const ir=JSON.parse(bytes);assert.equal(canonicalJson(ir),bytes.toString());lane.contract(ir);return ir;
}
/**
 * Verify the named Fin release for the selected suite.
 *
 * @param suite - Selected application or signature suite.
 * @param options - Inputs and settings for the selected operation.
 */
export function checkNamedPortableFin(suite,options)
{
	const {profile,trace}=options,lane=finReplayLane(suite);
	assert.ok(Object.hasOwn(finLanguages,profile));const outputs=lane.expected(profile);
	assert.deepEqual(trace.observations,[false,true].map(relocated=>({relocated,outputs})));
	checkPortableResolver(lane.packageName,options);
}

/** @file Authenticate the original scripting clients and both author routes, separately from their release archives. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const trees={
	ordinary: "49fbca21e2e5aef52c6e24f8bc090616aca4b17017c8de02a56b978fe9550e3a"
	, reviewed: "392ded846621299a933cca9b811d001aae1ea92f21e3a6a74ea42265b0f52e3a"
};
/**
 * Match all 13 original inputs and the regenerated Lean trees before invoking the compiler.
 *
 * @param inputs - Hashes of the actual on-disk fixture, installer helpers and downstream callers.
 * @param authors - Recomputed ordinary and reviewed source tree identities.
 * @param review - Exact reviewed IR bytes.
 */
export function checkScriptingNullInputs(inputs,authors,review)
{
	assert.equal(Object.keys(inputs).length,13);assert.equal(sha256(canonicalJson(inputs)),"075ba22925bdb859dfeb849f3044840631e0df3142352bba007ec140289ada78");
	assert.deepEqual(authors,trees);assert.equal(review,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");
}
/**
 * Ensure the four actual builds share neither an author checkout nor an output directory.
 *
 * @param rows - Per-route build root fingerprints and cache settings in execution order.
 */
export function checkScriptingNullBuildRoots(rows)
{
	assert.deepEqual(Object.keys(rows).sort(),["ordinary","reviewed"]);
	const seen=new Set();
	for(const roots of Object.values(rows))
	{
		assert.deepEqual(roots.map(v=>v.pass),["first","second"]);
		for(const {author,release,cache} of roots)
		{
			assert.deepEqual(cache,{policy: "off",directory: null});
			for(const h of [author,release])
			{assert.match(h,/^[0-9a-f]{64}$/u);assert.ok(!seen.has(h));seen.add(h);}
		}
	}
	assert.equal(seen.size,8);
}

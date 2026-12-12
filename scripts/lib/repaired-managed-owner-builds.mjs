/** @file Join eight successful compiler calls to the actual NuGet, Maven or Composer handoffs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const expected={
	dotnet: ["nuget","feb5d708ba66cc5e4154732d783654c2f46d580657593334e3d0b564b0420189"]
	, jvm: ["maven","9f714c3d492c117a3d39b7a4039eddc3fbceb7bbcf7a7ecf68d5ad2bfe5f0a9f"]
	, php: ["php-native","2b4a91a2d93aa17580ee925a1a6e28b8f294b621d75a9b9468d34605d92f58b2"]
	, wit: ["wit-wasi","9bbd020606f193ba8a5aa203101a76c15222efa5c7494ccd2f1f4b89c8fd26a9"]
};
/**
 * Validate both sets of original build, receipt and public API identities without borrowing a sibling target.
 *
 * @param group - Explicit selected package ecosystem.
 * @param rows - Earlier and later clean builds' package sets.
 * @param captures - Observations made when each actual compiler call returned.
 */
export function managedOwnerRoots(group,rows,captures)
{
	assert.ok(Object.hasOwn(expected,group));assert.equal(rows.length,2);assert.equal(captures.length,2);const roots=new Set();
	for(const [i,cases] of rows.entries())
	{
		const bindings={};assert.deepEqual(cases.map(s=>s.route),["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"]);
		assert.deepEqual(Object.keys(captures[i]).sort(),cases.map(s=>s.tree).sort());
		for(const s of cases)
		{
			const b=captures[i][s.tree];assert.deepEqual([b.tree,b.receipt,b.cache,b.targets],[s.tree,s.receipt,{policy: "off",directory: null},[expected[group][0]]]);
			bindings[s.route]=b.binding;
			for(const v of [b.author,b.output])
			{assert.match(v,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(v));roots.add(v);}
		}
		assert.equal(sha256(canonicalJson(bindings)),expected[group][1]);
	}
	assert.equal(roots.size,16);
}

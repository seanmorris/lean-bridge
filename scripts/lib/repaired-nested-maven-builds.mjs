/** @file Check isolated Maven builds for nested record packages. */
import assert from "node:assert/strict";
import {basename} from "node:path";
/**
 * Match the installed callers and both actual compiler calls, without counting a route from this comparison.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param row - Recorded observations for one author route.
 * @param baseline - Original nested Maven control.
 * @param seen - Previously encountered identities used to reject reuse.
 */
export function checkNestedMavenPair(captures,row,baseline,seen=new Set())
{
	const {route,mode,author,build,clients,runtime}=baseline;
	assert.deepEqual([row.route,row.mode,row.author,row.build,row.clients,row.runtime],[route,mode,author,build,clients,runtime]);
	assert.equal(captures.length,2);const archives=Object.fromEntries(Object.entries(build.archives).map(([p,v])=>[basename(p),v]));
	for(const [i,c] of captures.entries())
	{
		assert.deepEqual(c,{
			pass: ["first","second"][i]
			, route
			, mode
			, author: c.author
			, output: c.output
			, cache: {policy: "off",directory: null}
			, config: author.config
			, review: author.review
			, tree: author.tree
			, binding: build.bindingIrSha256
			, runtime
			, receipt: build.receiptSha256
			, archives
			, model: build.modelSha256
			, compiled: build.compiledSha256});
		for(const v of [c.author,c.output])
		{assert.match(v,/^[a-f0-9]{64}$/u);assert.ok(!seen.has(v),"reused JVM author or output");seen.add(v);}
	}
}

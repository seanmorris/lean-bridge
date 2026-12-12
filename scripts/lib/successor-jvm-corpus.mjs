/** @file Keep JVM package identity, caller direction and both authoring routes distinct. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmFixtures} from "./candidate-jvm-corpus.mjs";

export const jvmCorpusLane={
	verifier: "b5d465fb42bf510ab8b96ab7fe9e8c4ebf53081f"
	, artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
	, run: 48924466578,job: 150471450987,only: "jvm-corpus"
	, workflow: "candidate-jvm-corpus.yml",tag: "unified-jvm-corpus"
	, title: "Installed successor Java and Kotlin corpus"
	, setup: ["Check out the immutable PR candidate separately","Install the pinned producer toolchain"]
	, execution: "Build twice and run the original Java and Kotlin callers"
	, uploadStep: "Retain Maven handoffs and installed caller evidence"
	, requireSuccess: true,maxMiB: 768
};
/**
 * Attribute only public argument, return, field and callback directions observed by the actual client.
 *
 * @param r - Replayed build comparisons and original public callers.
 * @param lane - Pinned hosted producer (or named frozen diagnostic control).
 */
export function jvmCorpusClaims(r,lane=jvmCorpusLane)
{
	const ids=new Set(),fixtures=lane.only==="jvm-structured"?["structured-callables"]:Object.keys(jvmFixtures);
	assert.deepEqual([r.product,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[lane.artifactProduct,lane.verifier,lane.run,lane.job,1]);
	assert.equal(r.scope,r.product===jvmCorpusLane.artifactProduct?"successor-jvm-installed-corpus":"frozen-jvm-control-no-successor-credit");
	assert.match(r.hosted.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.deepEqual(Object.keys(r.results).sort(),[...fixtures].sort());assert.deepEqual(Object.keys(r.passes).sort(),[...fixtures].sort());
	assert.equal(r.comparison,sha256(canonicalJson({candidate: r.product,verifier: r.verifier,results: r.results,failures: []})));
	for(const f of fixtures)
	{
		const builds=r.passes[f],routes=r.results[f];assert.deepEqual(Object.keys(builds).sort(),["first","second"]);
		assert.deepEqual(builds.first.facts,builds.second.facts);assert.deepEqual(builds.first.packages,builds.second.packages);
		assert.deepEqual(routes.map(v=>v.path),["ordinary-source","reviewed-ir"]);assert.notEqual(routes[0].source,routes[1].source);
		for(const pass of Object.values(builds))for(const k of ["tap","report","test"])assert.match(pass[k],/^[0-9a-f]{64}$/u);
		for(const row of routes)
		{
			const p=builds.first.packages[row.path];
			assert.deepEqual([row.artifacts.find(a=>a.path.endsWith(".jar"))?.sha256,row.artifacts.find(a=>a.path.endsWith(".pom"))?.sha256,row.receipt,row.model,row.bindingIr,row.runtime],[p.jar,p.pom,p.receipt,p.model,p.binding,p.runtime]);
			assert.deepEqual(row.callers.map(v=>v.profile),["java","kotlin"]);
			for(const c of row.callers)
			{
				assert.ok(c.checks>jvmFixtures[f][2]);assert.equal(c.rejections.length,jvmFixtures[f][3][c.profile==="java"?0:1]);
				const facts=builds.first.facts[row.path][c.profile];assert.equal(facts.length,{callables: 19,compounds: 3,"structured-callables": 8}[f]);
				for(const {shape,positions} of facts)for(const site of positions)
				{
					assert.ok(!(shape==="unit"&&site==="callback-parameter"),"Unobserved Unit callback argument");
					ids.add([c.profile,shape,row.path,site].join("/"));
				}
			}
		}
	}
	return [...ids].sort();
}

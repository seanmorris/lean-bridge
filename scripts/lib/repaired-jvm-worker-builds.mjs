/** @file Tie the offline-installed JVM publisher to its actual author roots and original reviewed API. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const jvmWorkerBuildTrees={
	ordinary: "c71625bf0e8649fc5bffda2509cef1ad75b1282ee433600732e754eb35c37f7d"
	, peer: "0201927b8c9476065131460ea36037f2cc6ac6f69f448c84d6097b4f593f8378"
	, reviewed: "e1e50965ea56c46e826d9781dce47118010d73d25ea4b0691242a2e28f6cc48c"
};
const ir={ordinary: "f70443c3e441061b598d3f5c41b1c202621298c31bf5eee347f1044151bcc9c9",peer: "2728a79d1abd7923e329b3f2019567fb8df8a97a48b4a9be2e7769f54ac31d0f"};
/**
 * All 21 original author, test and dependency inputs are unchanged. The one changed input is the repaired CLI file list.
 *
 * @param inputs - File digests from the actual immutable checkout.
 */
export function checkJvmWorkerInputs(inputs)
{
	const path="config/cli-package.v1.json";assert.equal(Object.keys(inputs).length,22);
	assert.equal(inputs[path],"087cc0e240cc47ff61e0525a29f8e048dadc6c1d5e22c8ac5d267f6cf8e1e5d5");
	assert.equal(sha256(canonicalJson({...inputs,[path]: "b09add4dc15c917a44d1d9c7e72bcefcc3733db09d9500d29aaa6860986f32e7"})),"f916f993b5906b043dfd782d6d345b8a7dcd9813dc6b8830838ace7117b09a1c");
}
/**
 * Require all three CLI executions in each pass, verified against the six original Maven publications.
 *
 * @param trials - Both completed test passes with real downstream results.
 */
export function checkJvmWorkerBuilds(trials)
{
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);const roots=new Set();
	for(const {builds,facts} of trials)
	{
		assert.deepEqual(Object.keys(builds).sort(),Object.keys(jvmWorkerBuildTrees));
		for(const [route,tree] of Object.entries(jvmWorkerBuildTrees))
		{
			const b=builds[route],p=facts.packs[route];assert.deepEqual([p.tree,p.ir],[tree,ir[route==="peer"?"peer":"ordinary"]]);
			assert.deepEqual([b.route,b.tree,b.receipt,b.cache,b.targets],[route,p.tree,p.receipt,{policy: "off",directory: null},["maven"]]);
			for(const h of [b.author,b.output])
			{assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(h));roots.add(h);}
		}
	}
	assert.equal(roots.size,12);
}

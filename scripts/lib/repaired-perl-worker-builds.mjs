/** @file Tie the four-ABI CPAN handoff to each actual native compiler call and its separately supplied review. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {sha256} from "../../src/capsule/node.mjs";
export const perlWorkerFrozenReview="2238ba0db6a8b87be23cfbfa21e6b4a1d651d7600b85d5959333b48f087a8f0e";
/**
 * Capture the Perl worker compiler invocation.
 *
 * @param build - Compiler output under review.
 * @param options - Inputs and settings for the selected operation.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function capturePerlWorkerBuild(build,options,route)
{
	const author=await realpath(options.projectRoot),cfg=JSON.parse(await readFile(join(author,"lean-bridge.exports.json")));
	assert.ok(["ordinary","peer","reviewed"].includes(route));assert.equal(Object.hasOwn(cfg,"exports"),route!=="reviewed");
	if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"public.binding-ir.json"))),perlWorkerFrozenReview);
	const cache={policy: "off",directory: null},b=await build({...options,cache}),output=await realpath(options.outputRoot);
	const raw=await readFile(join(output,"package-set-receipt.json")),r=JSON.parse(raw),ir=await readFile(join(output,"binding-ir.json")),review=sha256(ir);
	const binding=hashBindingIr(JSON.parse(ir)),e=JSON.parse(await readFile(join(output,"host-export-evidence.json")));
	assert.deepEqual([b.project,b.output,b.targets,b.profile,b.packages],[author,output,["cpan"],"native-perl-task-v1",r.packages]);
	assert.deepEqual(r.profiles,[{id: b.profile,bindingIrSha256: binding,runtimeIdentity: b.nativeRuntimeIdentity}]);
	assert.deepEqual([b.bindingIrSha256,e.sourceTreeSha256,e.selection.perlTaskObjects,e.reviewedSourceSha256],[binding,r.source.treeSha256,true,route==="reviewed"?perlWorkerFrozenReview:null]);
	if(route!=="peer")assert.equal(review,perlWorkerFrozenReview);
	const archives=Object.fromEntries(r.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.role,p.artifacts[0].sha256];}));
	assert.deepEqual(Object.keys(archives).sort(),["component","runtime"]);
	return {route,author: sha256(author),output: sha256(output),cache,targets: b.targets,profile: b.profile,binding,review,tree: e.sourceTreeSha256,receipt: sha256(raw),native: b.nativeRuntimeIdentity,archives};
}
/**
 * Check the Perl worker captures against the reported trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param trials - Completed producer trials for this release.
 */
export function checkPerlWorkerBuilds(captures,trials)
{
	const roots=new Set();assert.deepEqual(captures.map(p=>p.pass),["first","second"]);assert.deepEqual(trials.map(p=>p.pass),["first","second"]);
	for(const [i,{builds}] of captures.entries())
	{
		assert.deepEqual(builds.map(b=>b.route),["ordinary","peer","reviewed"]);
		assert.equal(builds[0].binding,builds[2].binding);assert.notEqual(builds[0].binding,builds[1].binding);
		for(const b of builds)
		{
			const p=trials[i].facts[b.route],archives=Object.fromEntries(Object.entries(p.packs).map(([k,x])=>[k,x.archive]));
			assert.deepEqual([b.cache,b.targets,b.profile,b.review,b.tree,b.receipt,b.native,b.archives],[{policy: "off",directory: null},["cpan"],"native-perl-task-v1",p.review,p.tree,p.receipt,p.packs.component.native,archives]);
			assert.equal(p.packs.runtime.native,b.native);assert.match(b.binding,/^[0-9a-f]{64}$/u);if(b.route!=="peer")assert.equal(b.review,perlWorkerFrozenReview);
			for(const h of [b.author,b.output])
			{assert.match(h,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(h));roots.add(h);}
		}
	}
	assert.deepEqual(captures[0].builds.map(b=>b.binding),captures[1].builds.map(b=>b.binding));
}

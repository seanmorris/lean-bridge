/** @file Observe the real canonical PHP build and supply the historical review independently of the first build. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpWorkerProfile,phpWorkerTest} from "./candidate-php-worker-contract.mjs";
export const phpWorkerFrozenReview="d8819ab0e1de0d8581879effd9b9d29441c4e5587f9d1dc8f0dd75e0c2772ab5";
/**
 * Stage the PHP worker fixture from the original release.
 *
 * @param original - Original input or control for this comparison.
 * @param cwd - Working directory of the source checkout.
 */
export function repairedPhpWorkerFixture(original,cwd)
{
	assert.equal(sha256(original),"32931ea54a9cfec6bbe7776b867c12b01deb7cd57728671f0ce83b6ed97c5f00");
	const base=dirname(join(cwd,phpWorkerTest)),rewritten=original.toString().replace(/from "(\.[^"]+)";/gu,(_,path)=>"from "+JSON.stringify(pathToFileURL(resolve(base,path)).href)+";");
	const replace=(s,from,to)=>{assert.equal(s.split(from).length,2);return s.replace(from,to);};
	const header='import {observePhpWorkerBuild} from '+JSON.stringify(import.meta.url)+';\nconst frozen=await readFile(process.env.LEAN_BRIDGE_PHP_WORKER_REVIEW,"utf8");assert.equal(sha256(frozen),'+JSON.stringify(phpWorkerFrozenReview)+');\n';
	return header+replace(replace(rewritten,"const built=await buildCanonicalProject({","const built=await observePhpWorkerBuild(buildCanonicalProject,route,{"),"else review=ir;","else {assert.equal(ir,frozen);review=frozen;}");
}
/**
 * Capture the PHP worker compiler invocation.
 *
 * @param build - Compiler output under review.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param options - Inputs and settings for the selected operation.
 */
export async function observePhpWorkerBuild(build,route,options)
{
	const cfg=JSON.parse(await readFile(join(options.projectRoot,"lean-bridge.exports.json")));
	assert.deepEqual([options.targets,Object.hasOwn(cfg,"exports")],[["php-native"],route==="ordinary"]);assert.ok(["ordinary","reviewed"].includes(route));
	if(route==="reviewed")assert.equal(sha256(await readFile(join(options.projectRoot,"workshop.binding-ir.json"))),phpWorkerFrozenReview);
	const actual={...options,cache: {policy: "off",directory: null}},built=await build(actual),root=await realpath(options.outputRoot);
	const raw=await readFile(join(root,"package-set-receipt.json")),r=JSON.parse(raw),ir=await readFile(join(root,"binding-ir.json")),ev=JSON.parse(await readFile(join(root,"host-export-evidence.json")));
	assert.equal(r.packages.length,1);const [pkg]=r.packages;assert.equal(pkg.artifacts.length,1);
	assert.deepEqual([built.profile,built.packages,built.project,built.output,built.targets],[phpWorkerProfile,r.packages,await realpath(options.projectRoot),root,actual.targets]);
	assert.deepEqual([ev.sourceTreeSha256,ev.reviewedSourceSha256,sha256(ir)],[r.source.treeSha256,route==="reviewed"?phpWorkerFrozenReview:null,phpWorkerFrozenReview]);
	assert.deepEqual([built.nativeRuntimeIdentity,built.bindingIrSha256,ev.selection.phpNativeTaskObjects],[pkg.runtimeIdentity,r.profiles[0].bindingIrSha256,true]);
	const b={route,author: sha256(built.project),output: sha256(root),cache: actual.cache,targets: actual.targets,tree: ev.sourceTreeSha256,receipt: sha256(raw),review: sha256(ir),binding: built.bindingIrSha256,runtime: pkg.runtimeIdentity,archive: pkg.artifacts[0].sha256};
	await writeFile(join(process.env.LEAN_BRIDGE_PHP_WORKER_CAPTURES,route+".json"),canonicalJson(b),{flag: "wx"});return built;
}
/**
 * Compare PHP worker build captures with their trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param trials - Completed producer trials for this release.
 */
export function checkPhpWorkerBuilds(captures,trials)
{
	const roots=new Set();assert.deepEqual(captures.map(c=>c.pass),["first","second"]);assert.deepEqual(trials.map(t=>t.pass),["first","second"]);
	for(const [i,c] of captures.entries())
	{
		assert.deepEqual(c.builds.map(b=>b.route),["ordinary","reviewed"]);
		for(const b of c.builds)
		{const p=trials[i].packs[b.route];assert.deepEqual([b.cache,b.targets,b.tree,b.receipt,b.review,b.runtime,b.archive],[{policy: "off",directory: null},["php-native"],p.tree,p.receipt,phpWorkerFrozenReview,p.runtime,p.archive.sha256]);assert.equal(p.review,b.review);assert.match(b.binding,/^[0-9a-f]{64}$/u);
			for(const id of [b.author,b.output])
			{assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id));roots.add(id);}
		}
	}
	assert.equal(roots.size,8);assert.deepEqual(captures[0].builds.map(b=>b.binding),captures[1].builds.map(b=>b.binding));
}

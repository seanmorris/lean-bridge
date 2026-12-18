/** @file Record the original recursive Wasmtime fixture's cache-off author calls before its scratch roots disappear. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const routes=["ordinary-source","reviewed-ir"];
/**
 * Capture a recursive WIT build in its working directory.
 *
 * @param build - Compiler output under review.
 * @param options - Inputs and settings for the selected operation.
 * @param folder - Working directory for the trial.
 */
export async function observeRecursiveWitBuild(build,options,folder)
{
	const actual={...options,cache: {policy: "off",directory: null}},result=await build(actual);
	const capture=await witnessWitBuild(actual,result);
	await writeFile(join(folder,capture.route+".json"),canonicalJson(capture),{flag: "wx"});return result;
}
/**
 * Read the real emitted package set and compare it with the summary returned by this compiler invocation.
 *
 * @param actual - Options passed to the compiler with caching disabled.
 * @param result - Completed WIT package build.
 */
export async function witnessWitBuild(actual,result)
{
	const {projectRoot,outputRoot,targets,cache}=actual;
	assert.deepEqual(cache,{policy: "off",directory: null});
	const read=(...p)=>readFile(join(outputRoot,...p)),raw=await read("package-set-receipt.json"),r=JSON.parse(raw);
	const model=JSON.parse(await read("native/component/model.json")),identity=model.sourceIdentity,review=identity.reviewedBindingIr;
	const route=review?routes[1]:routes[0];
	if(review)
	{assert.ok(["api.binding-ir.json","reviewed.binding-ir.json"].includes(review.path));assert.equal(sha256(await readFile(join(projectRoot,review.path))),review.sourceSha256);}
	assert.deepEqual(targets,["wit-wasi"]);
	assert.equal(r.packages.length,1);assert.equal(r.packages[0].artifacts.length,1);
	const pkg=r.packages[0],a=pkg.artifacts[0];assert.deepEqual(result.packages,[{archive: basename(a.path),name: pkg.name,version: pkg.version,bytes: a.bytes,sha256: a.sha256,compilerAccess: false}]);
	assert.deepEqual([r.source.treeSha256,r.profiles[0].bindingIrSha256,r.profiles[0].runtimeIdentity],[identity.sourceTreeSha256,model.bindingIrSha256,r.packages[0].runtimeIdentity]);
	return {
		route
		, author: sha256(await realpath(projectRoot))
		, output: sha256(await realpath(outputRoot))
		, cache
		, targets
		, tree: r.source.treeSha256
		, receipt: sha256(raw)
		, binding: model.bindingIrSha256
		, runtime: r.profiles[0].runtimeIdentity
		, archive: r.packages[0].artifacts[0].sha256};
}
/**
 * Match the recursive WIT compiler captures to the recorded trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 */
export function checkRecursiveWitBuilds(captures,rows)
{
	assert.deepEqual(captures.map(p=>p.pass),["first","second"]);assert.deepEqual(rows.map(r=>r.path),routes);const roots=new Set();
	for(const {builds} of captures)
	{
		assert.deepEqual(builds.map(b=>b.route),routes);
		for(const [i,b] of builds.entries())
		{
			const r=rows[i];assert.deepEqual([b.tree,b.receipt,b.binding,b.runtime,b.archive,b.targets,b.cache],[r.tree,r.receipt,r.binding,r.runtime,r.archive.sha256,["wit-wasi"],{policy: "off",directory: null}]);
			for(const p of [b.author,b.output])
			{assert.match(p,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(p));roots.add(p);}
		}
	}
	assert.equal(roots.size,8);
}

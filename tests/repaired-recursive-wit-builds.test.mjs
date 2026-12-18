/** @file Check the recursive Wasmtime build witness against original package identities and distinct authors. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRecursiveWitBuilds,observeRecursiveWitBuild} from "../scripts/lib/repaired-recursive-wit-builds.mjs";
const bytes=await readFile(new URL("../docs/evidence/successor-c601940/wit-recursive-sdk-hosted.json",import.meta.url)),{rows}=JSON.parse(bytes);
test("recursive WIT observes the compiler-facing package summary and emitted receipt as different formats",async()=>{
	const base=await mkdtemp(join(tmpdir(),"lb-recursive-wit-observer-"));try
{
		const b=rows[0],projectRoot=join(base,"author"),outputRoot=join(base,"output"),folder=join(base,"capture");
		await Promise.all([mkdir(projectRoot),mkdir(join(outputRoot,"native/component"),{recursive: true}),mkdir(folder)]);
		const pkg={name: "structured",version: "1.0.0",runtimeIdentity: b.runtime,artifacts: [b.archive]};
		const receipt={source: {treeSha256: b.tree},profiles: [{bindingIrSha256: b.binding,runtimeIdentity: b.runtime}],packages: [pkg]};
		// Ordinary declarations can be annotated in Lean; no explicit exports array is required.
		await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson({modules: ["Structured"]}));
		await writeFile(join(outputRoot,"native/component/model.json"),canonicalJson({sourceIdentity: {sourceTreeSha256: b.tree},bindingIrSha256: b.binding}));
		await writeFile(join(outputRoot,"package-set-receipt.json"),canonicalJson(receipt));
		const req={projectRoot,outputRoot,targets: ["wit-wasi"]},result={packages: [{archive: basename(b.archive.path),name: pkg.name,version: pkg.version,sha256: b.archive.sha256,bytes: b.archive.bytes,compilerAccess: false}]};
		let invoked=false;const run=async args=>{assert.deepEqual(args,{...req,cache: {policy: "off",directory: null}});invoked=true;return result;};
		assert.equal(await observeRecursiveWitBuild(run,req,folder),result);assert.ok(invoked);
		const captured=JSON.parse(await readFile(join(folder,"ordinary-source.json")));assert.deepEqual([captured.tree,captured.receipt,captured.archive],[b.tree,sha256(canonicalJson(receipt)),b.archive.sha256]);
		await assert.rejects(observeRecursiveWitBuild(async()=>({packages: receipt.packages}),req,folder),{code: "ERR_ASSERTION"});
		const review="api.binding-ir.json",source=canonicalJson({reviewed: true});await writeFile(join(projectRoot,review),source);
		await writeFile(join(outputRoot,"native/component/model.json"),canonicalJson({sourceIdentity: {sourceTreeSha256: b.tree,reviewedBindingIr: {path: review,sourceSha256: sha256(source)}},bindingIrSha256: b.binding}));
		await observeRecursiveWitBuild(run,req,folder);assert.equal(JSON.parse(await readFile(join(folder,"reviewed-ir.json"))).route,"reviewed-ir");
		await writeFile(join(projectRoot,review),"changed");await assert.rejects(observeRecursiveWitBuild(run,req,folder),{code: "ERR_ASSERTION"});
}finally
{await rm(base,{recursive: true,force: true});}
});
test("a sibling Wasmtime SDK, copied roots, stale binding, or cache hit cannot witness the paired builds",()=>{
	const captures=["first","second"].map(pass=>({pass
	, builds: rows.map(r=>({
		route: r.path
		, tree: r.tree
		, receipt: r.receipt
		, binding: r.binding
		, runtime: r.runtime
		, archive: r.archive.sha256
		, author: sha256(pass+r.path+"a")
		, output: sha256(pass+r.path+"o")
		, targets: ["wit-wasi"]
		, cache: {policy: "off",directory: null}}))}));
	checkRecursiveWitBuilds(captures,rows);
	for(const mutate of [c=>{c.pop();},c=>{c[0].builds[0].cache.policy="use";},c=>{c[1].builds[1].author=c[0].builds[0].output;},c=>{c[0].builds[1].archive=rows[0].archive.sha256;},c=>{c[1].builds[0].binding="0".repeat(64);}])
	{const copy=structuredClone(captures);mutate(copy);assert.throws(()=>checkRecursiveWitBuilds(copy,rows));}
});

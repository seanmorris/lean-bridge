/** @file Capture the actual recursive C# compiler invocation before the unchanged acceptance helper repacks and removes it. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeRecursiveCallableExports,nativeRecursiveCallableArities,nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {recursiveNugetInputDigest} from "./candidate-dotnet-recursive-replay.mjs";
import {recursivePortableReview} from "./candidate-portable-recursive.mjs";

const sum=v=>sha256(canonicalJson(v));
/**
 * Load the original recursive NuGet control.
 */
export async function recursiveNugetControl()
{
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/nuget-recursive.json",import.meta.url));
	assert.equal(sha256(b),"38a8be3acc59119e54f4fcf823366d76a19a581cd7c9e70d157d84ddc3b2b63f");return JSON.parse(b);
}
/**
 * Check recursive NuGet compiler inputs.
 *
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkRecursiveNugetInputs(inputs)
{
	const helper="tests/helpers/copied-fixture-install.mjs";
	assert.equal(inputs[helper],"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707");
	assert.equal(sum({...inputs,[helper]: "d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5"}),recursiveNugetInputDigest);
}
const config=route=>({
	schemaVersion: 1
	, modules: ["Structured"]
	, targets: {nuget: {name: "Lean.Structured",version: "1.0.0"}}
	,
	...route==="ordinary-source"?{exports: nativeRecursiveCallableExports,arities: nativeRecursiveCallableArities}:{}});
/**
 * Capture the recursive NuGet compiler invocation with caching disabled.
 *
 * @param b - Completed build returned by the compiler.
 * @param original - Original input or control for this comparison.
 * @param actual - Options passed to the compiler with caching disabled.
 */
export async function captureRecursiveNugetBuild(b,original,actual)
{
	const cache={policy: "off",directory: null};assert.deepEqual(actual,{...original,cache});
	const project=await realpath(actual.projectRoot),output=await realpath(actual.outputRoot);
	assert.deepEqual([b.project,b.output,b.profile,b.ecosystem,b.backend,b.targets,actual.targets],
		[project,output,"native-library-v1","nuget","ordinary-dotnet-v1",["nuget"],["nuget"]]);
	const modelBytes=await readFile(join(output,"native/component/model.json")),m=JSON.parse(modelBytes),review=m.sourceIdentity.reviewedBindingIr;
	const route=review?"reviewed-ir":"ordinary-source",raw=await readFile(join(project,"lean-bridge.exports.json"));
	assert.equal(raw.toString(),canonicalJson(config(route)));
	if(review)
	{
		assert.equal(review.path,"structured.binding-ir.json");const ir=await readFile(join(project,review.path),"utf8");
		assert.equal(ir,canonicalJson(nativeRecursiveCallableReviewedIr()));assert.equal(sha256(ir),recursivePortableReview);
		assert.equal(review.source,ir);assert.equal(review.semanticSha256,b.reviewedBindingIrSha256);
	}else assert.equal(b.reviewedBindingIrSha256,undefined);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
	assert.deepEqual(receipt.source,{treeSha256: m.sourceIdentity.sourceTreeSha256});
	assert.deepEqual(receipt.profiles,[{id: b.profile,bindingIrSha256: b.bindingIrSha256,runtimeIdentity: b.runtimeIdentity}]);
	assert.deepEqual([b.nativeRuntimeIdentity,b.bindingIrSha256],[b.runtimeIdentity,m.bindingIrSha256]);
	assert.equal(receipt.packages.length,1);const [p]=receipt.packages;
	assert.deepEqual([p.target,p.name,p.version,p.role,p.runtimeIdentity,p.runtimeDelivery,p.requires],["nuget","Lean.Structured","1.0.0","component",b.runtimeIdentity,"embedded",[]]);
	assert.equal(p.artifacts.length,1);const [a]=p.artifacts;
	assert.deepEqual(b.packages,[{archive: basename(a.path),name: p.name,version: p.version,bytes: a.bytes,sha256: a.sha256,compilerAccess: false}]);
	return {
		route
		, author: sha256(project)
		, output: sha256(output)
		, cache
		, config: sha256(raw)
		, review: review?recursivePortableReview:null
		, tree: receipt.source.treeSha256
		, binding: b.bindingIrSha256
		, model: sha256(modelBytes)
		, runtime: b.runtimeIdentity
		, receipt: result.receiptSha256
		, archive: a.sha256};
}
/**
 * Verify the recursive NuGet build capture and isolated roots.
 *
 * @param c - Recorded application or producer evidence.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param facts - Expected package metadata and hashes.
 * @param runtime - Runtime selected by the installed package.
 * @param old - Original package record for the same author routes.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkRecursiveNugetCapture(c,route,facts,runtime,old,roots)
{
	assert.equal(route,old.route);assert.deepEqual([facts.tree,facts.binding,facts.model],[old.tree,old.facts.binding,old.facts.model]);
	for(const k of ["doc","recursive","sites","original","negative","lifetimes"])assert.deepEqual(facts[k],old.facts[k]);
	assert.deepEqual(c,{
		route
		, author: c.author
		, output: c.output
		, cache: {policy: "off",directory: null}
		, config: sum(config(route))
		, review: route==="ordinary-source"?null:recursivePortableReview
		, tree: facts.tree
		, binding: facts.binding
		, model: facts.model
		, runtime
		, receipt: facts.receipt
		, archive: facts.archive});
	for(const v of [c.author,c.output])
	{assert.match(v,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(v),"reused recursive NuGet build directory");roots.add(v);}
}

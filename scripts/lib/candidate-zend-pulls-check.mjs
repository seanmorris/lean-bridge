/** @file Distinguish observed public iterator behavior from reproducible package bytes. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {pullsRoutes} from "./candidate-zend-pulls-project.mjs";

export const pullsReviewSha = "6c053115d2f5342683fcb6a8feb32a5bd5b82875107175f66bda4d8a0ef994be";
export const pullsBinding = "1aa021581d3c2ebcd4748066eff020d0bfe235f76fbb5d1014661d064a661e21";
export const pullsSource = {"ordinary-source": "2c065ede5a6d72c6ede87c6df1f1b9b1b5142ce28b970df7f70161e993d0a48f"
	, "reviewed-ir": "3d1bdffb126bc31b5028193de81292a43fae47a27b78675ff490f688c569e18f"};
export const pullsTrace = {
	sequence: ["0","1"]
	, exhausted: []
	, afterBreak: "402"
	, openError: ["Pulls.checked","open"]
	, stepError: ["Pulls.nextChecked","pull λ"]
	, unit: [[null],"Pulls.nextUnit","unit step"]
	, nestedResult: ["value λ","1"]
	, closeTwice: ["1207","1207"]
	, beforeShutdown: "1207"
	, afterShutdown: "1208"
};

/**
 * Check the reviewed Lean API, including item types and distinct factory and step errors.
 *
 * @param bytes - Exact reviewed interface.
 */
export function checkPullsReview(bytes)
{
	const api=JSON.parse(bytes),prim=name=>({kind: "primitive",name});
	const table={
		sequence: ["BaseIO",prim("uint32"),[]]
		, checked: ["EIO",prim("uint32"),["error:EIO.Pulls.checked","error:Step.Pulls.checked"]]
		, units: ["IO",prim("unit"),["error:IO.Error","error:Step.Pulls.units"]]
		, replies: ["BaseIO",{kind: "apply",constructor: "result",arguments: [prim("uint32"),prim("string")]},[]]};
	assert.equal(api.declarations.filter(d=>d.resultMode==="iterator").length,4);
	for(const [name,next] of pullsRoutes)
	{
		const d=api.declarations.find(d=>d.source.declaration==="Pulls."+name),ext=d.source.extensions;
		const [effect,item,errors]=table[name];
		assert.equal(d.resultMode,"iterator");assert.deepEqual(d.result.type,item);
		assert.deepEqual(d.parameters.map(p=>p.type),[prim("uint32")]);assert.deepEqual(d.failure.errors,errors);
		assert.equal(ext["lean-lang.org/effect"],effect);assert.equal(ext["lean-bridge.dev/pull-effect"],effect);
		assert.deepEqual(ext["lean-bridge.dev/pull-protocol"],{open: "Pulls."+name,next: "Pulls."+next,close: "Pulls.finish"});
	}
	assert.equal(hashBindingIr(api),pullsBinding);assert.equal(sha256(bytes),pullsReviewSha);
	return api;
}

/**
 * Locate the single compiler header path and compare every byte outside it.
 *
 * @param left - First clean build's unmodified extension.
 * @param right - Second clean build's unmodified extension.
 */
export function comparePullsLibraries(left,right)
{
	const split=b=>{
		const suffix=Buffer.from("/php-wasm/runtime/include/lean/lean.h\0");
		const at=b.indexOf(suffix);assert.ok(at>=0 && b.indexOf(suffix,at+1)===-1);
		const start=b.lastIndexOf(0,at)+1,end=at+suffix.length-1;
		const path=b.subarray(start,end);assert.match(path.toString(),/^\/[^\0\n]+\/\.lean-bridge-php-wasm-project-[a-zA-Z0-9]+\/php-wasm\/runtime\/include\/lean\/lean\.h$/u);
		return {start,end,path,before: b.subarray(0,start),after: b.subarray(end)};
	};
	const a=split(left),b=split(right);
	assert.ok(!left.equals(right) && !a.path.equals(b.path));
	assert.deepEqual([a.start,a.end],[b.start,b.end]);assert.ok(a.before.equals(b.before)&&a.after.equals(b.after));
	return {offset: a.start,length: a.path.length,paths: [sha256(a.path),sha256(b.path)],unchangedPrefix: sha256(a.before),unchangedSuffix: sha256(a.after)};
}

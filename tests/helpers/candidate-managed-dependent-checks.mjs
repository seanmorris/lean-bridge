/** @file Bind the dependent managed signature to its live natural number argument. */
import assert from "node:assert/strict";
import test from "node:test";
import {dependentFinReviewedIr} from "./managed-dependent-fin.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkLiveBindings,livePins,boundaryOutput,liveOutputs} from "../../scripts/lib/candidate-managed-dependent.mjs";
test("the independent live-bound review is not a fixed bound or the wrong Nat argument",()=>{
	const ir=dependentFinReviewedIr();assert.equal(sha256(canonicalJson(ir)),livePins.review);checkLiveBindings(ir);
	for(const replacement of [{kind: "fin",bound: "10"},{kind: "fin-parameter",parameter: 0},null])
{
		const x=structuredClone(ir),d=x.declarations.find(v=>v.name==="label");d.source.extensions["lean-lang.org/refinements"].parameters[2]=replacement;
		assert.throws(()=>checkLiveBindings(x));
}
});
test("all three public clients must reject the live bound and recover after the move",()=>{
	for(const [h,n] of [["java",2037],["kotlin",2036],["dotnet",2036]])
{
		const o="dependent-fin-ok:"+n+"\n",out=[[o,o],[boundaryOutput,boundaryOutput]];assert.equal(liveOutputs(h,out),n);
		out[1][1]=boundaryOutput.replace("arg1","arg0");assert.throws(()=>liveOutputs(h,out));
}
});

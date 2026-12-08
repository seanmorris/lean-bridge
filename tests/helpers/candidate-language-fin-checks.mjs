/** @file Distinguish which party supplies a checked callback value and which type carries the field bound. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {test} from "node:test";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {languageFinContract,finLanguageTrees} from "../../scripts/lib/candidate-language-fin.mjs";
import {callbackFinReviewedIr} from "./callback-fin-fixture.mjs";
import {reviewedCallbackFinReview} from "./reviewed-callback-fin-fixture.mjs";

test("a leased Lean result is not a host-produced bounded reply",()=>{
	const model=callbackFinReviewedIr(),result=languageFinContract(model);
	assert.equal(sha256(canonicalJson(model)),"4dba9813f6b740b40b95f1c7bfb2dd2ed46d8db64eba4d200011424dd70c4c67");
	assert.deepEqual(result.positions,["callback-parameter","callback-result","field"]);
	assert.throws(()=>languageFinContract(reviewedCallbackFinReview({hostReply: true})));
	for(const change of [
		v=>{v.types.find(t=>t.id===result.counter).source.extensions["lean-lang.org/refinements"].result=null;}
		, v=>{v.types.find(t=>t.id===result.visit).source.extensions["lean-lang.org/refinements"].parameters[0].bound="10";}
		, v=>{v.types.find(t=>t.id===result.tile).source.extensions["lean-lang.org/nominal-refinements"].fields.reverse();}
		, v=>{v.declarations.find(d=>d.name==="scaler").result.ownership="borrow";}
	]){
		const bad=structuredClone(model);change(bad);assert.throws(()=>languageFinContract(bad));
	}
});
test("the ordinary and reviewed author tree pins come from the original package receipts",()=>{
	for(const [route,pin] of Object.entries(finLanguageTrees))
	{
		const base="docs/evidence/callback-fin-native-hosts-hosted-20261028/hosted/output/languages/callback-fin-languages-ci/evidence/";
		const receipt=JSON.parse(execFileSync("git",["show","226b7fe8:"+base+route+"/handoff/package-set-receipt.json"]));
		assert.equal(receipt.source.treeSha256,pin);assert.deepEqual(receipt.packages.map(p=>p.target),["cargo","pypi","rubygems"]);
	}
});

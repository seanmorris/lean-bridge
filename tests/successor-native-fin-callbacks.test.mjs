/** @file A Lean result returning a closure is not a bounded value produced by an application callback. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {optionReplyContract} from "../scripts/lib/candidate-fin-option-replies.mjs";
import {managedCallbackFinContract} from "../scripts/lib/candidate-managed-callback-fin.mjs";
import {nativeFinCallbackSpec} from "../scripts/lib/successor-native-fin-callbacks.mjs";

test("bounded host inputs and replies are different compiler contracts",()=>{
	const input=nativeFinCallbackSpec("fin-callback-input"),reply=nativeFinCallbackSpec("fin-callback-reply");
	assert.deepEqual(managedCallbackFinContract(input.review()).visit,{parameters: [{kind: "fin",bound: "5"}],result: null});
	assert.equal(optionReplyContract(reply.review()).calls.maybe.bound,"5");
	assert.throws(()=>optionReplyContract(input.review()));assert.throws(()=>managedCallbackFinContract(reply.review()));
	const wrong=reply.review(),cb=wrong.types.find(t=>t.id===wrong.declarations.find(d=>d.name==="maybe").parameters[0].type.id);
	cb.source.extensions["lean-lang.org/refinements"].result.arguments[0].bound="6";
	assert.throws(()=>optionReplyContract(wrong));
	for(const spec of [input,reply])for(const h of ["c","cpp"])
	{
		assert.notEqual(spec.pins.ordinary,spec.pins.reviewed);
		assert.deepEqual(spec.caller("ordinary",h,readFileSync),spec.caller("reviewed",h,readFileSync));
	}
});

/** @file A Lean result returning a closure is not a bounded value produced by an application callback. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {optionReplyContract} from "../scripts/lib/candidate-fin-option-replies.mjs";
import {managedCallbackFinContract} from "../scripts/lib/candidate-managed-callback-fin.mjs";
import {nativeFinCallbackSpec} from "../scripts/lib/successor-native-fin-callbacks.mjs";
import {witFinRepliesSuite as wit} from "../scripts/lib/successor-wit-fin-replies.mjs";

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
test("Wasmtime host replies must preserve the complete recovery trace and a result wider than 64 bits",async()=>{
	const output="replies:100,200,10,0,10\n";assert.deepEqual(wit.parseOutput(output),{initial: 100,recovered: 200,wide: [10,0,10]});
	assert.throws(()=>wit.parseOutput("replies:100,200,10,0,0\n"));assert.throws(()=>wit.parseOutput("replies:100,100,10,0,10\n"));
	const src=(await wit.programs()).original.toString();assert.ok(src.includes("assert(a.entries==3)"));
	assert.ok(src.includes("&& a.drops==1 && b.drops==1 && c.drops==1"));
});

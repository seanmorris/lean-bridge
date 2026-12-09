/** @file Reject direct scalar results, erased callback bounds and unrelated export coverage as callback Fin evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {callbackFinReviewedIr} from "./callback-fin-fixture.mjs";
import {managedCallbackFinContract,managedCallbackSubtypeContract} from "../../scripts/lib/candidate-managed-callback-fin.mjs";

test("both Fin directions belong to the declared callbacks, not just the enclosing function",()=>{
	const original=callbackFinReviewedIr(),facts=managedCallbackFinContract(original);assert.equal(facts.counter.result.bound,"10");assert.equal(facts.visit.parameters[0].bound,"5");
	for(const key of ["counter","visit","scaler"]){
		const ir=structuredClone(original),decl=ir.declarations.find(d=>d.id==="lean:ReviewedCallbacks."+key);
		const type=ir.types.find(t=>t.id===(key==="visit"?decl.parameters[0]:decl.result).type.id);
		decl.source.extensions["lean-lang.org/refinements"]=type.source.extensions["lean-lang.org/refinements"];
		delete type.source.extensions["lean-lang.org/refinements"];
		assert.throws(()=>managedCallbackFinContract(ir));
	}
});
test("reversed bounds or an extra host-produced Fin reply cannot satisfy this witness",()=>{
	const ir=callbackFinReviewedIr(),d=ir.declarations.find(x=>x.id==="lean:ReviewedCallbacks.counter"),type=ir.types.find(t=>t.id===d.result.type.id);
	type.source.extensions["lean-lang.org/refinements"]={parameters:[{kind:"fin",bound:"10"}],result:null};assert.throws(()=>managedCallbackFinContract(ir));
	const more=callbackFinReviewedIr();more.declarations.push({id:"lean:ReviewedCallbacks.three"});assert.throws(()=>managedCallbackFinContract(more));
});
test("Fin, callback subtype and direct subtype result are distinct requirements",()=>{
	assert.throws(()=>managedCallbackSubtypeContract(callbackFinReviewedIr()));
});

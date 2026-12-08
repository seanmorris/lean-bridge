/** @file Independently specify the application-produced optional Fin replies in the original FinReplies project. */
import assert from "node:assert/strict";
import {callbackSemanticSignature} from "../../src/analyze/callback-signature.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reviewedCallbackFinReview} from "../../tests/helpers/reviewed-callback-fin-fixture.mjs";

export const optionRepliesFixture="tests/fixtures/onboarding/native-fin-replies";
export const optionReplyTrees={ordinary: "530b84ea4ed5a00c7a38196e53ea20c998a5257e61c8e28b01b86dc35892ad45",reviewed: "6cb20b3f6e89259974a18565f663393a0a8f9ac35624029064643407a4559039"};
export const optionReplyClient={success: "option-fin-valid",checks: 8,boundary: "option-fin-bounds:6-refused:6-recovered:continuation-suppressed\n",module: "lean_finreplies"};
const bounds={maybe: "5",none0: "0",wide: "184467440737095516170",twice: "5"};
/** Supply the mathematical bounds independently of the ordinary compile and keep the original helper's checked call lifetimes. */
export function optionRepliesReview()
{
	const base=reviewedCallbackFinReview(),visit=base.declarations.find(d=>d.name==="visit");
	const apply=base.declarations.find(d=>d.name==="apply"),callback=id=>base.types.find(t=>t.id===id);
	const unbounded=callback(apply.parameters[0].type.id),types=new Map([[unbounded.id,unbounded]]);
	const declarations=[];for(const [name,bound] of Object.entries(bounds))
	{
		const cb=structuredClone(unbounded),refinements={parameters: [null],result: {kind: "option",arguments: [{kind: "fin",bound}]}};
		cb.callable.result.type={kind: "apply",constructor: "option",arguments: [{kind: "primitive",name: "nat"}]};
		const identity="Callback"+sha256(canonicalJson({...callbackSemanticSignature(cb.callable),refinements})).slice(0,20);
		cb.name=identity;cb.id="bridge:"+identity;cb.source.declaration=identity;cb.source.extensions={"lean-lang.org/refinements": refinements};types.set(cb.id,cb);
		const d=structuredClone(visit),q="FinReplies."+name;d.id="lean:"+q;d.name=name;d.overloadKey=q;d.source.declaration=q;d.documentation.summary="Call "+q+".";
		d.parameters[0].type.id=cb.id;
		if(name==="twice") d.parameters.push({...structuredClone(apply.parameters[0]),name: "arg1"});
		declarations.push(d);
	}
	return {...base,component: {id: "finreplies@1.0.0",name: "finreplies",version: "1.0.0"},types: [...types.values()],declarations,documentation: {summary: "A host can return an optional bounded digit.",details: ""}};
}
/**
 * Decisions come from the review; ordinary authoring supplies names only, never bounds or a failure placeholder.
 *
 * @param route - Ordinary source or independent review.
 */
export function optionRepliesConfig(route)
{
	assert.ok(["ordinary","reviewed"].includes(route));const targets=Object.fromEntries(["pypi","rubygems","cargo"].map(k=>[k,{name: "finreplies",version: "1.0.0"}]));
	return {schemaVersion: 1,modules: ["FinReplies"],targets,...route==="ordinary"?{exports: Object.keys(bounds).map(n=>"FinReplies."+n)}:{}};
}
/**
 * Check the result of the application-supplied callback, never the enclosing exported Nat result.
 *
 * @param ir - Independent review or extracted package API.
 */
export function optionReplyContract(ir)
{
	const calls={};assert.deepEqual(ir.declarations.map(d=>d.name).sort(),Object.keys(bounds).sort());
	const nat={kind: "primitive",name: "nat"};
	for(const d of ir.declarations)
	{
		assert.equal(d.source.declaration,"FinReplies."+d.name);assert.deepEqual(d.result.type,nat);
		const p=d.parameters[0];assert.equal(p.ownership,"borrow");assert.deepEqual(p.lifetime,{scope: "call",anchor: null});
		const cb=ir.types.find(t=>t.id===p.type.id),ref={parameters: [null],result: {kind: "option",arguments: [{kind: "fin",bound: bounds[d.name]}]}};
		assert.deepEqual(cb.source.extensions["lean-lang.org/refinements"],ref);
		assert.deepEqual(cb.callable.parameters.map(a=>a.type),[nat]);assert.deepEqual(cb.callable.result.type,{kind: "apply",constructor: "option",arguments: [nat]});
		assert.equal(d.parameters.length,d.name==="twice"?2:1);calls[d.name]={callback: cb.id,bound: bounds[d.name]};
		if(d.name==="twice")
		{
			const second=d.parameters[1];assert.equal(second.ownership,"borrow");const f=ir.types.find(t=>t.id===second.type.id);
			assert.deepEqual(f.callable.result.type,nat);assert.deepEqual(f.callable.parameters.map(a=>a.type),[nat]);
			assert.ok(!f.source.extensions["lean-lang.org/refinements"]);assert.notEqual(f.id,cb.id);
		}
	}
	return {direction: "application-to-lean",container: "option",calls,failureValue: "none"};
}

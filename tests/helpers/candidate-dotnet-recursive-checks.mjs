/** @file A direct alias argument, a nonrecursive array or a caller that skips the plain control cannot replace this C# witness. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";
import {dotnetRecursiveSites} from "../../scripts/lib/candidate-dotnet-recursive.mjs";
const get=p=>readFileSync(p);
test("C# recursive and nested-alias sites match the independently reviewed contract",()=>{
	const ir=nativeRecursiveCallableReviewedIr(),s=dotnetRecursiveSites(ir,get);
	assert.deepEqual(s.contract.recursive,["parameter","result","callback-parameter","callback-result"]);assert.notEqual(s.contract.aliases.Alias,s.contract.aliases.Plain);
	for(const edit of [x=>{x.types.find(t=>t.id==="lean:Structured.Tree").cases[1].fields[0].type.arguments[0]={kind:"primitive",name:"nat"};},
		x=>{const ds=x.declarations;ds.find(d=>d.name==="callNestedAlias").parameters[1].type=ds.find(d=>d.name==="callNestedPlain").parameters[1].type;}]){
		const bad=structuredClone(ir);edit(bad);assert.throws(()=>dotnetRecursiveSites(bad,get));
	}
	assert.throws(()=>dotnetRecursiveSites(ir,p=>get(p).toString().replaceAll("Api.CallNestedPlain","Api.CallNestedAlias")));
});

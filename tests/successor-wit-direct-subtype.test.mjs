/** @file Only the checked parameter and Lean-produced result from the route's own scalar caller count. */
import assert from "node:assert/strict";
import test from "node:test";
import {directSubtypeWitSuite as suite} from "../scripts/lib/successor-wit-direct-subtype.mjs";
import {checkSubtypeDeclaration} from "../scripts/lib/candidate-direct-subtype.mjs";

test("both Subtype callers observe the checked constructor, copied result and recovery",async()=>{
	const programs=await Promise.all(Object.keys(suite.trees).map(r=>suite.programs(r)));assert.notDeepEqual(programs[0],programs[1]);
	for(const [i,p] of programs.entries())
	{
		const c=p.original.toString();assert.ok(c.includes('refused("scalar", args, 1, "'+(i?"value0":"arg0")+' was rejected by StructuralSubtypes.checkedPositive")'));
		assert.ok(c.includes("structuralsubtypes_wasmtime_close(session);\n  CHECK(same(&out, &expected))"));
	}
	const ir=suite.review();checkSubtypeDeclaration(ir);const scalar=ir.declarations.find(d=>d.name==="scalar");
	scalar.source.extensions["lean-lang.org/refinements"].result.constructor="StructuralSubtypes.checkedPositive";assert.throws(()=>checkSubtypeDeclaration(ir));
	const expected={checks: 9262,rejections: 1042,snapshotControls: 12};assert.deepEqual(suite.parseOutput(JSON.stringify(expected)),expected);
	assert.throws(()=>suite.parseOutput(JSON.stringify({...expected,rejections: 1041})));
});
test("Wasmtime must expose a Nat limb list on both sides of scalar",()=>{
	const fn={name: "scalar",kind: "freestanding",params: [{name: "arg0",type: 0}],result: 0};
	const functions={scalar: fn,...Object.fromEntries(Array.from({length: 11},(_,i)=>["other"+i,{}]))};
	const doc={types: [{kind: {list: "u32"}}],interfaces: ["native","api"].map(name=>({name,functions: structuredClone(functions)}))};
	suite.signatures(doc);doc.interfaces[1].functions.scalar.result=2;doc.types.push({kind: {type: 0}},{kind: {type: 1}});suite.signatures(doc);
	for(const bad of [{list: "u8"},{type: 2},{type: 30},{type: -1}])
	{doc.types[1].kind=bad;assert.throws(()=>suite.signatures(doc));}
});

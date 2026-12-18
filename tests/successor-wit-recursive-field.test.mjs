/** @file A tree-typed field must point to the same recursive variant and list of children as the public tree function. */
import assert from "node:assert/strict";
import test from "node:test";
import {witRecursiveFieldSuite as suite} from "../scripts/lib/successor-wit-recursive-field.mjs";

const record=(...fields)=>({record: {fields: fields.map(([name,type])=>({name,type}))}});
/** A minimal WIT graph, including separate public functions on the two interfaces. */
function document()
{
	const ref=i=>({name: "lb-graph-ref"+i,kind: record(["index","u32"])});
	const cases=[{name: "branch",type: 5},{name: "leaf",type: 6}];
	const types=[
		ref(0),ref(1),ref(2)
		, {kind: record(["tree",1])}
		, {kind: {variant: {cases}}}
		, {kind: record(["children",2])}
		, {kind: record(["payload","u32"])}
		, {kind: {list: 1}},{kind: {list: 3}},{kind: {list: 4}},{kind: {list: 7}}
		, {kind: record(["nodes0",8],["nodes1",9],["nodes2",10])}
		, {kind: record(["root",0],["nodes",11])}
		, {kind: record(["root",1],["nodes",11])}
	];
	const fn=type=>({kind: "freestanding",params: [{name: "value0",type}],result: type});
	return {types,interfaces: ["native","api"].map(name=>({name,functions: {envelope: fn(12),tree: fn(13)}}))};
}
test("Wasmtime envelope field and branch children must refer to the public recursive tree",async()=>{
	suite.signatures(document());
	for(const change of [d=>d.types[3].kind.record.fields[0].type=0,d=>d.types[7].kind.list=0,d=>d.interfaces[1].functions.envelope.result=13])
	{const doc=document();change(doc);assert.throws(()=>suite.signatures(doc));}
	const original=(await suite.programs()).original;assert.ok(original.includes("recursive_wasmtime_close(session)"));
	assert.deepEqual(suite.parseOutput("recovered branch: 2 children, retained leaf: 73\n"),{children: 2,retainedLeaf: 73});
	assert.throws(()=>suite.parseOutput("recovered branch: 2 children, retained leaf: 99\n"));
});

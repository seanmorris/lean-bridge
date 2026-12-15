/** @file Distinguish a checked callback reply from the result of an exported function. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addPositiveExportResults,positiveExportResult} from "../../scripts/lib/candidate-portable-subtype-result.mjs";

test("a checked callback reply is not an export result unless the outer signature says so",()=>{
	const ir={types: [{id: "cb",kind: "callback"}]
	, declarations: [{id: "lean:CallbackSubtypes.callHost",name: "callHost"
		, parameters: [{type: {kind: "named",id: "cb"}}]
		, result: {ownership: "copy",type: {kind: "primitive",name: "nat"}}
		, source: {declaration: "CallbackSubtypes.callHost"
		, extensions: {"lean-lang.org/refinements": {
			parameters: [null],result: {kind: "subtype",constructor: null}}}}}]};
	assert.equal(positiveExportResult(ir).position,"result");
	for(const mutate of [
		f=>{f.source.extensions["lean-lang.org/refinements"].result=null;}
		, f=>{f.result.type.name="uint64";}
		, f=>{f.parameters[0].type.kind="primitive";}
		, f=>{f.source.extensions["lean-lang.org/refinements"].result.constructor="someOtherConstructor";}
	]) {
		const copy=structuredClone(ir); mutate(copy.declarations[0]); assert.throws(()=>positiveExportResult(copy));
	}
});

test("the authentic supplement adds four results and cannot replace an existing case or its donor",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")), map=new Map();
	assert.equal(addPositiveExportResults(map,ledger,read),4);
	assert.deepEqual([...map.keys()].sort(),["ruby","rust"].flatMap(host=>["ordinary-source","reviewed-ir"].map(path=>host+"/subtype/"+path+"/result")));
	const collision=new Map([["rust/subtype/reviewed-ir/result",{}]]);
	assert.throws(()=>addPositiveExportResults(collision,ledger,read)); assert.equal(collision.size,1);
	for(const which of ["portable-subtype-result","portable-callback-subtype"])
{
		const out=new Map(); assert.throws(()=>addPositiveExportResults(out,ledger,n=>read(n===which?"portable-callback-checked-record":n)));
		assert.equal(out.size,0);
}
});

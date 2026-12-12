/** @file Exercise native PHP attribution before spending a hosted qualification slot. */
import assert from "node:assert/strict";
import test from "node:test";
import {componentRecordFields} from "../scripts/lib/candidate-component-record-fields.mjs";
import {nativePhpCorpusLane,nativePhpCorpusPositions} from "../scripts/lib/successor-native-php-corpus.mjs";
import {phpCollectionConsumer} from "./helpers/php-collection-fixture.mjs";
import {collectionReviewedIr} from "./helpers/collection-fixture.mjs";

test("native Composer cannot select the wasm32 job or omit a required suite",()=>{
	const lane=nativePhpCorpusLane("php-callables",1,2);
	assert.equal(lane.expectedUploads.length,6);assert.equal(new Set(lane.expectedUploads).size,6);assert.ok(lane.requireSuccess);
	assert.throws(()=>nativePhpCorpusLane("php-wasm-callables",1,2));assert.throws(()=>nativePhpCorpusLane("php-variants",0,2));
});
test("collection nested fields are not a substitute for invoking a public array operation",()=>{
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const ir=collectionReviewedIr(),src=phpCollectionConsumer("strict",route),fields=componentRecordFields("php-collections",ir,src);
		const row={path: route,facts: {fields}},check=(contract,client)=>nativePhpCorpusPositions("php-collections",contract,client,row);
		const ids=check(ir,src),prefix="php-native/";
		for(const shape of ["array","record"])for(const p of ["parameter","result","field"])assert.ok(ids.includes(prefix+shape+"/"+route+"/"+p));
		assert.ok(ids.includes(prefix+"bool/"+route+"/result"));
		assert.ok(!ids.includes(prefix+"uint32/"+route+"/parameter"));
		assert.throws(()=>check(ir,src.replace("same(callPublic($reverse, []), []);","")));
		const changed=structuredClone(ir);changed.declarations.find(d=>d.id==="lean:Collections.arrayReverseUInt32").result.type={kind: "primitive",name: "uint32"};
		assert.throws(()=>check(changed,src));
		assert.throws(()=>nativePhpCorpusPositions("php-collections",ir,src,{path: route,facts: {fields: fields.slice(1)}}));
	}
});

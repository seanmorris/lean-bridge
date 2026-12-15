/** @file Reject scalar alias erasure, array substitution and observations from a different public caller. */
import assert from "node:assert/strict";
import test from "node:test";
import {nativeContainerField} from "../../scripts/lib/candidate-native-container-fields.mjs";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
import {listReviewedIr} from "./list-fixture.mjs";
import {nativeAliasConsumer} from "./native-alias-consumers.mjs";
import {nativeListConsumer} from "./native-list-consumers.mjs";
for(const [fixture,review,client,decl] of [["aliases",nativeAliasReviewedIr,nativeAliasConsumer,"lean:Aliases.change_packet"],["lists",listReviewedIr,nativeListConsumer,"lean:Lists.transform"]])
test(fixture+" requires an observed record member on both C-family hosts",async()=>{
	for(const host of ["c","cpp"])
{
		const source=await client(host),ir=review(),fact=nativeContainerField(ir,fixture,host,source);
		assert.deepEqual([fact.declaration,fact.position],[decl,"field"]);
		assert.throws(()=>nativeContainerField(ir,fixture,host,source+" "));
		const changed=structuredClone(ir),f=changed.types.find(t=>t.id===fact.record).fields.find(f=>f.name===fact.member);
		if(fixture==="aliases")f.type={kind: "primitive",name: "uint32"};else f.type.constructor="array";
		assert.throws(()=>nativeContainerField(changed,fixture,host,source));
}
});

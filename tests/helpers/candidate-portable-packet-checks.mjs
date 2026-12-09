/** @file A list-shaped host value or an arbitrary Rust compile error is not a packet-field witness. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {packetMemberSites,packetRejections,portablePacketPins} from "../../scripts/lib/candidate-portable-packet-inputs.mjs";
import {rubyAliasReviewedIr} from "./ruby-alias-fixture.mjs";
import {rubyVariantReviewedIr} from "./ruby-variant-fixture.mjs";

for(const [suite,mk] of [["aliases",rubyAliasReviewedIr],["variants",rubyVariantReviewedIr]]){
	test(suite+" uses the independently reviewed member, not its lowered storage type",()=>{
		const ir=mk(),sites=packetMemberSites(suite,ir);assert.equal(sha256(canonicalJson(ir)),portablePacketPins[suite].review);
		assert.deepEqual(sites.map(s=>s.member),suite==="aliases"?["count"]:["current","events"]);
		const packet=ir.types.find(t=>t.name==="Packet");
		const f=packet.fields.find(f=>f.name===(suite==="aliases"?"count":"events"));
		f.type=suite==="aliases"?{kind:"primitive",name:"uint32"}:{...f.type,constructor:"array"};
		assert.throws(()=>packetMemberSites(suite,ir));
	});
	test(suite+" requires a type rejection at each specific field assignment",async()=>{
		const source=await readFile(new URL("../fixtures/candidate-portable-packets/"+suite+"-invalid.rs",import.meta.url));
		const lines=source.toString().split("\n");
		const errors=[3,4].map(i=>({code:"E0308",level:"error",message:"mismatched types",primary:[{file_name:"src/bin/invalid_packet.rs",text:[{text:lines[i-1]}],line_start:i,line_end:i}]}));
		assert.deepEqual(packetRejections(suite,source,errors),[3,4]);
		for(const bad of [[errors[0]], [errors[1],errors[1]], [{...errors[0],code:"E0432"},errors[1]]])assert.throws(()=>packetRejections(suite,source,bad));
	});
}

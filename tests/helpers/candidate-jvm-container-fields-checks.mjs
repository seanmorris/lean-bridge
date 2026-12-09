/** @file The source, actual public call and embedded field type must all agree. */
import assert from "node:assert/strict";
import test from "node:test";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
import {cVariantReviewedIr} from "./c-variant-fixture.mjs";
import {packetPrograms,jvmPacketMembers} from "../../scripts/lib/candidate-jvm-container-fields.mjs";

for(const host of ["java","kotlin"])for(const fixture of ["aliases","variants"]){
	const alias=fixture==="aliases",ir=(alias?nativeAliasReviewedIr:cVariantReviewedIr)(),p=packetPrograms(fixture,host);
	test(host+" "+fixture+" compares the members on a real round trip",()=>{
		assert.deepEqual(jvmPacketMembers(fixture,host,ir,p).map(x=>[x.shape,x.member]),alias?[["alias","count"]]:[["variant","current"],["list","events"]]);
	});
	test(host+" "+fixture+" rejects a changed public call and a flattened field",()=>{
		const call=alias?"Api.changePacket(packet)":"Api.echoNested(nested)";
		assert.throws(()=>jvmPacketMembers(fixture,host,ir,{...p,source:p.source.replaceAll(call,"unrelated()")}));
		const wrong=structuredClone(ir);
		const member=wrong.types.find(t=>t.name==="Packet").fields.find(f=>f.name===(alias?"count":"events"));
		member.type=alias?{kind:"primitive",name:"uint32"}:{...member.type,constructor:"array"};
		assert.throws(()=>jvmPacketMembers(fixture,host,wrong,p));
	});
	if(host==="kotlin")test(fixture+" Kotlin credit requires the Kotlin projection, not just Java interop",()=>{
		const key=alias?"metadata":"source",term=alias?"metadataVerify(copied.count == 42L)":"current.count == 7L";
		assert.throws(()=>jvmPacketMembers(fixture,host,ir,{...p,[key]:p[key].replace(term,"true")}));
	});
}

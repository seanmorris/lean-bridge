/** @file Identify the public call and exact record member supplying an alias or List field witness. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

export const nativeContainerFieldSuites={
	"native-aliases": ["native","aliases","ALIAS","installed C/C++ aliases retain public names and exact copied target semantics"]
	, "native-lists": ["native","lists","LIST","ordinary and reviewed List packages preserve C/C++ values after offline installation"]
};
const callers={
	aliases: {c: "c067fe092dbafb9007ee78320141ac7e9fd2671f250d6cd771b883f4e5575bd4",cpp: "affc5d67fa78b2b8bfebe6cafb40d057cc2386f6068d52808b1b1143049b500d"}
	, lists: {c: "427b282b1bb8602cc997fc52649795706c0b3bef53a9583cd06a4ee118414be8",cpp: "3b7dd4ea016692f84519d883e384c7f8ca3e4d30e38d45704b302019b85f30e0"}
};
/**
 * Select the native container application for a host.
 *
 * @param fixture - Lean project under test.
 * @param host - Downstream language or runtime profile.
 */
export function nativeContainerCaller(fixture,host)
{
	assert.ok(Object.hasOwn(callers,fixture)&&Object.hasOwn(callers[fixture],host));return callers[fixture][host];
}
/**
 * Check the public members of the selected container fixture.
 *
 * @param ir - Public binding IR for this author route.
 * @param fixture - Lean project under test.
 */
export function containerMemberContract(ir,fixture)
{
	assert.ok(Object.hasOwn(callers,fixture));
	const alias=fixture==="aliases",ns=alias?"Aliases":"Lists",named=name=>({kind: "named",id: "lean:"+ns+"."+name});
	const one=xs=>{assert.equal(xs.length,1);return xs[0];},type=name=>one(ir.types.filter(t=>t.id===named(name).id));
	const decl=one(ir.declarations.filter(d=>d.id===named(alias?"change_packet":"transform").id));
	const packet=named(alias?"PacketView":"Packet");assert.deepEqual(decl.parameters.map(p=>p.type),[packet]);assert.deepEqual(decl.result.type,packet);
	assert.equal(type("Packet").kind,"record");const field=one(type("Packet").fields.filter(f=>f.name===(alias?"count":"sequences")));
	const u32={kind: "primitive",name: "uint32"};
	if(alias)
	{
		for(const [n,target] of [["PacketView",named("Packet")],["Count",named("AU32")],["AU32",u32]])assert.deepEqual([type(n).kind,type(n).target],["alias",target]);
		assert.deepEqual(field.type,named("Count"));
	}else
	{const list=t=>({kind: "apply",constructor: "list",arguments: [t]});assert.deepEqual(field.type,list(list(u32)));}
	return {shape: alias?"alias":"list",position: "field",declaration: decl.id,record: type("Packet").id,member: field.name};
}
/**
 * Identify the installed field exercised by the native container client.
 *
 * @param ir - Public binding IR for this author route.
 * @param fixture - Lean project under test.
 * @param host - Downstream language or runtime profile.
 * @param client - Downstream application under test.
 */
export function nativeContainerField(ir,fixture,host,client)
{
	const fact=containerMemberContract(ir,fixture);
	assert.equal(sha256(client),nativeContainerCaller(fixture,host));
	const text=client.toString(),terms=fixture==="aliases"?(host==="c"?["aliases_change_packet(&packet, &packet_out, &error)","packet_out.count == 42","packet.count == 41"]:["api::change_packet(packet)","changed.count == 42 && packet.count == 41"])
		:(host==="c"?["lists_transform(&packet, &copied, &error)","copied.sequences.data[1].data[0] == 3"]:["api::transform(packet)","copied.sequences == std::vector<std::vector<uint32_t>>({{}, {3, 2, 1}})"]);
	for(const s of terms)assert.ok(text.includes(s),s);return fact;
}

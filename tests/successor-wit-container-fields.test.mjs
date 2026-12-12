/** @file Record-field credit requires the specific Wasmtime caller, archived value oracle, and moved SDK providers. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {containerMemberContract} from "../scripts/lib/candidate-native-container-fields.mjs";
import {variantPacketFields} from "../scripts/lib/candidate-variant-packet-fields.mjs";
import {witContainerFields} from "../scripts/lib/successor-wit-container-fields.mjs";

for(const [name,shape,member,bad] of [["aliases","alias","count","Count"],["lists","list","sequences",null],["variants","variant","current","Signal"]])
{
	test("the "+name+" Wasmtime witness binds the source call to its record member",async()=>{
		const suite=witContainerFields(name),api=suite.review(),{original}=await suite.programs();
		const inspect=ir=>name==="variants"?variantPacketFields(ir)[0]:containerMemberContract(ir,name);
		const site=inspect(api);assert.deepEqual([site.shape,site.member,site.position],[shape,member,"field"]);
		const program=original.toString();const call={aliases: 'expect("change-packet", packet(round), expected)',lists: 'expect("transform", packet(round, false), packet(round, true))',variants: 'expect("echo-nested", nested(round), nested(round))'};
		assert.ok(program.includes(call[name]));
		const t=api.types.find(r=>r.id===site.record).fields.find(f=>f.name===member).type;
		if(bad)assert.ok(t.id.endsWith("."+bad));else assert.equal(t.constructor,"list");
		api.types.find(r=>r.id===site.record).fields.find(f=>f.name===member).type={kind: "primitive",name: "uint32"};assert.throws(()=>inspect(api));
	});
}

test("alias field evidence rejects a foreign caller, incomplete checks, or the old SDK after relocation",async()=>{
	const suite=witContainerFields("aliases"),{original}=await suite.programs();
	const names=["libcomponent_"+"a".repeat(20)+".so","libaliases.so","libaliases_wasmtime.so","liblean_bridge_native.so","libleanshared.so","libwasmtime.so"];
	const providers=Object.fromEntries(names.map(n=>[n,sha256(n)])),binary=sha256("exe");
	const value={hostVersion: "42.0.1",primitives: 19,copiesSurviveSessionClose: true,results: [],checks: 409138,calls: 2653,rejections: 43,aliases: 27};
	const stages=Object.fromEntries(["installed","moved","reoccupied"].map(s=>[s,{binary,value,providers: Object.fromEntries(names.map(n=>[n,{file: (s==="installed"?s:"moved")+"/lib/"+n,sha256: providers[n]}]))}]));
	const t={author: sha256("author"),consumer: sha256("consumer"),clients: {original: {source: sha256(original),binary,stages}}};
	suite.check(t,providers);const foreign=await witContainerFields("lists").programs();
	for(const damage of [
		c=>{c.source=sha256(foreign.original);}
		, c=>{c.stages.moved.value.rejections--;}
		, c=>{c.stages.reoccupied.providers["libaliases.so"]=c.stages.installed.providers["libaliases.so"];}
	]){const bad=structuredClone(t);damage(bad.clients.original);assert.throws(()=>suite.check(bad,providers));}
});

/** @file A list-shaped host value or an arbitrary Rust compile error is not a packet-field witness. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {packetMemberSites,packetRejections,portablePacketPins} from "../../scripts/lib/candidate-portable-packet-inputs.mjs";
import {packetApi} from "../../scripts/lib/candidate-portable-packet-api.mjs";
import {rubyAliasReviewedIr} from "./ruby-alias-fixture.mjs";
import {rubyVariantReviewedIr} from "./ruby-variant-fixture.mjs";
import {recursiveReviewedIr} from "./recursive-fixture.mjs";
import {installedRecursiveAdapter,packetProducerSpec} from "../../scripts/lib/candidate-portable-packet-replay.mjs";

test("shipped recursive layouts follow compiler order without relaxing the review or allowing a substituted adapter",()=>{
	const review=recursiveReviewedIr(),shipped=structuredClone(review);shipped.declarations.reverse();
	const layout=installedRecursiveAdapter(review,shipped);
	assert.notEqual(layout.layoutSha256,portablePacketPins.recursive.layout);
	assert.equal(installedRecursiveAdapter(review,review).layoutSha256,portablePacketPins.recursive.layout);
	shipped.declarations.pop();assert.throws(()=>installedRecursiveAdapter(review,shipped));
});

test("the recursive field replay cannot consume an alias or variant job or a sibling's archives",()=>{
	const sha="0".repeat(40),only=packetProducerSpec(sha,true),older=packetProducerSpec(sha);
	assert.deepEqual(Object.keys(only.batches),["recursive"]);assert.deepEqual(Object.keys(older.batches),["aliases","variants"]);
	assert.notEqual(only.tag,older.tag);
	assert.deepEqual(Object.keys(only.uploads),["recursive-control","recursive-first-ordinary-source","recursive-first-reviewed-ir","recursive-second-ordinary-source","recursive-second-reviewed-ir"]);
	assert.ok(only.steps.includes("Run both clean recursive builds and all portable packet callers"));
	assert.ok(!Object.keys(older.uploads).some(k=>Object.hasOwn(only.uploads,k)));
});

for(const host of ["python","ruby","rust"])test(host+" exposes the recursive Envelope.tree member through its installed entry point",async()=>{
	const name=host[0].toUpperCase()+host.slice(1),generator=await import("../../src/backends/"+host+"/copied-graph-package.mjs");
	const files=generator["generateCopied"+name+"GraphPackage"](recursiveReviewedIr());
	const paths={python: ["lean_recursive/__init__.py","lean_recursive/__init__.pyi"],ruby: ["lib/lean_bridge/recursive.rb"],rust: ["src/lib.rs"]}[host];
	const hashes=paths.map(p=>{
		const code=files[p],hash=packetApi("recursive",host,code);
		for(const from of ["envelope(","tree:","TreeAlias"])assert.throws(()=>packetApi("recursive",host,code.replaceAll(from,"wrong_member")));
		return hash;
	});assert.equal(new Set(hashes).size,1);
});
test("only the recursive field reached through the public Envelope operation qualifies",()=>{
	const ir=recursiveReviewedIr(),[site]=packetMemberSites("recursive",ir);
	assert.deepEqual(site,{shape: "recursive",member: "tree",position: "field",record: "lean:Recursive.Envelope",declaration: "lean:Recursive.envelope"});
	for(const mutate of [
		x=>{x.types.find(t=>t.name==="Envelope").fields[0].type={kind: "primitive",name: "uint32"};}
		, x=>{x.types.find(t=>t.name==="TreeAlias").target={kind: "primitive",name: "uint32"};}
		, x=>{x.declarations=x.declarations.filter(d=>d.id!==site.declaration);}
	]){const bad=structuredClone(ir);mutate(bad);assert.throws(()=>packetMemberSites("recursive",bad));}
});

for(const [suite,mk] of [["aliases",rubyAliasReviewedIr],["variants",rubyVariantReviewedIr]])
{
	for(const host of ["python","rust","ruby"])test(host+" "+suite+" public packet has the expected field and callable",async()=>{
		const f=await import("../../src/backends/"+host+"/generate.mjs"),name="generate"+host[0].toUpperCase()+host.slice(1)+"BindingPackage";
		const files=f[name](mk()),paths=host==="python"?["lean_"+suite+"/__init__.py","lean_"+suite+"/__init__.pyi"]:host==="ruby"?["lib/lean_bridge/"+suite+".rb"]:["src/lib.rs"];
		const method=suite==="aliases"?"change_packet":"echo_nested",field=suite==="aliases"?"count":"events";
		const hashes=paths.map(p=>{
			const api=files[p],hash=packetApi(suite,host,api);
			assert.throws(()=>packetApi(suite,host,api.replaceAll(method,"unrelated_call")));
			assert.throws(()=>packetApi(suite,host,api.replaceAll(field,"wrong_member")));
			return hash;
		});assert.equal(new Set(hashes).size,1);
	});
	test(suite+" uses the independently reviewed member, not its lowered storage type",()=>{
		const ir=mk(),sites=packetMemberSites(suite,ir);assert.equal(sha256(canonicalJson(ir)),portablePacketPins[suite].review);
		assert.deepEqual(sites.map(s=>s.member),suite==="aliases"?["count"]:["current","events"]);
		const packet=ir.types.find(t=>t.name==="Packet");
		const f=packet.fields.find(f=>f.name===(suite==="aliases"?"count":"events"));
		f.type=suite==="aliases"?{kind: "primitive",name: "uint32"}:{...f.type,constructor: "array"};
		assert.throws(()=>packetMemberSites(suite,ir));
	});
	test(suite+" requires a type rejection at each specific field assignment",async()=>{
		const source=await readFile(new URL("../fixtures/candidate-portable-packets/"+suite+"-invalid.rs",import.meta.url));
		const lines=source.toString().split("\n");
		const errors=[3,4].map(i=>({code: "E0308",level: "error",message: "mismatched types",primary: [{file_name: "src/bin/invalid_packet.rs",text: [{text: lines[i-1]}],line_start: i,line_end: i}]}));
		assert.deepEqual(packetRejections(suite,source,errors),[3,4]);
		for(const bad of [[errors[0]], [errors[1],errors[1]], [{...errors[0],code: "E0432"},errors[1]]])assert.throws(()=>packetRejections(suite,source,bad));
	});
}

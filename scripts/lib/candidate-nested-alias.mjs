/** @file Distinguish a callback that actually carries a Lean alias from one carrying its transparent target. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const named=id=>({kind: "named",id}),unique=(xs,p)=>{const hits=xs.filter(p);assert.equal(hits.length,1);return hits[0];};
export const aliasPositions=["callback-parameter","callback-result"];
/**
 * Resolve both public callbacks through the delivered IR. The plain control must have a different ID.
 *
 * @param ir - Independently supplied review or IR recovered from an installed archive.
 */
export function nestedAliasCallbacks(ir)
{
	const type=id=>unique(ir.types,t=>t.id===id),alias="lean:Structured.Alias",plain="lean:Structured.Payload",ids={};
	assert.deepEqual([type(alias).kind,type(alias).target,type(plain).kind],["alias",named(plain),"record"]);
	for(const [suffix,leaf] of [["Alias",alias],["Plain",plain]])
	{
		const nest={kind: "apply",constructor: "array",arguments: [{kind: "apply",constructor: "option",arguments: [named(leaf)]}]};
		const expected="bridge:Callback"+sha256(canonicalJson({parameters: [nest],result: nest})).slice(0,20);
		const decl=verb=>unique(ir.declarations,d=>d.id==="lean:Structured."+verb+"Nested"+suffix),call=decl("call"),make=decl("make");
		assert.deepEqual(call.parameters.map(p=>p.type),[named(plain),named(expected)]);assert.deepEqual(call.result.type,{kind: "primitive",name: "string"});
		assert.deepEqual(make.result.type,named(expected));const cb=type(expected);assert.deepEqual([cb.kind,cb.representation],["callback","identity"]);
		assert.deepEqual(cb.callable.parameters.map(p=>p.type),[nest]);assert.deepEqual(cb.callable.result.type,nest);ids[suffix]=expected;
	}
	assert.notEqual(ids.Alias,ids.Plain);return ids;
}

/**
 * Tie positive and negative public calls to the two separate compiled callback interfaces in this JAR.
 *
 * @param options - Original Java/Kotlin application, compiler result, package members and prior verified caller.
 */
export function jvmNestedAliasWitness(options)
{
	const {profile,program,result,ir,review,files,caller}=options,ids=nestedAliasCallbacks(ir);assert.deepEqual(ids,nestedAliasCallbacks(review));
	assert.ok(["java","kotlin"].includes(profile));const java=profile==="java",jprefix="org/leanbridge/structured/",root="META-INF/lean-bridge/jvm/src/main/java/"+jprefix;
	const code=files.get(root+"Api.java").toString().replace(/\bvalue([01])\b/gu,"arg$1"),interfaces={};
	for(const [suffix,id] of Object.entries(ids))
	{
		const simple="Fn"+id.slice("bridge:".length),fq="org.leanbridge.structured.Payload arg0",selected=(java?"":"Kotlin")+simple;
		assert.ok(code.includes("callNested"+suffix+"("+fq+", "+simple+" arg1)"));assert.ok(code.includes(simple+".LeanClosure makeNested"+suffix+"("+fq+")"));
		const path=jprefix+selected+".class",bytes=files.get(path);assert.equal(bytes.readUInt32BE(0),0xcafebabe);assert.ok(bytes.includes(Buffer.from(jprefix+selected)));interfaces[suffix]=sha256(bytes);
		const call=java?"Api.callNested"+suffix+"(payload, value -> value)":"Api.callNested"+suffix+"(payload) { it }";
		assert.ok(program.includes(call+(java?'.equals("nested\\0λ<none>nested\\0λ")':' == "nested\\u0000λ<none>nested\\u0000λ"')));
		assert.ok(program.includes("Api.makeNested"+suffix+"(payload)"));
	}
	assert.notEqual(interfaces.Alias,interfaces.Plain);assert.ok(program.includes(java?"alias.invoke(empty)[0].value().equals(payload)":"alias.invoke(emptyArray())[0].value() == payload"));
	const rejected=unique(result.observation.results,s=>s.id==="recursive/alias-callback");assert.equal(rejected.status,"rejected-at-compile-time");
	const codes=rejected.diagnostics.map(d=>d.code);assert.deepEqual(codes,java?["compiler.err.cant.apply.symbol"]:["RETURN_TYPE_MISMATCH","TYPE_MISMATCH"]);
	assert.ok(rejected.diagnostics.some(d=>d.message.includes(java?"Option<org.leanbridge.structured.Payload>":"Option<Payload")));
	const positive=unique(result.jvm.documentation,s=>s.id==="recursive-public-consumer");
	assert.equal(positive.sourceSha256,sha256(program));assert.equal(positive.sourceSha256,caller.program);
	return {ids,interfaces,api: caller.classes.Api,program: caller.program,archive: positive.archiveSha256,stdout: positive.stdout,rejection: rejected.sourceSha256,codes,positions: aliasPositions};
}

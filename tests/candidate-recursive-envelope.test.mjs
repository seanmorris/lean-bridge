/** @file Test recursive Envelope field, cycle and recovery behavior after relocation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {nativeRecursiveReviewedIr} from "./helpers/native-recursive-reviewed.mjs";
import {checkEnvelope,envelopeBoundary,envelopeCaller,envelopeHosts,envelopeModel,envelopeObserved,envelopePair,envelopeSite} from "../scripts/lib/candidate-recursive-envelope.mjs";

const routes=["ordinary-source","reviewed-ir"],dotnet="recursive-dotnet-installed:685:256\n";
const digest=n=>n.repeat(64),php=JSON.stringify({
	checks: 1457
	, rejections: 35
	, exports: 18
	, actualPhpBits: 64
	, hostVersion: "8.3.6"
	, compiledLean: true
	, installedPackage: true
	, nativeLibraries: Object.fromEntries(["libcomponent_0123456789abcdef0123.so","libleanshared.so","liblean_bridge_native.so","librecursive.so"].map(k=>[k,digest("4")]))})+"\n";
test("the admitted field is a copied Envelope with a genuinely recursive child",()=>{
	const ir=nativeRecursiveReviewedIr();assert.deepEqual(checkEnvelope(ir),envelopeSite);
	for(const mutate of [
		v=>{v.declarations.find(d=>d.name==="envelope").result.ownership="borrow";}
		, v=>{v.types.find(t=>t.name==="TreeAlias").target.id="lean:Recursive.Scalars";}
		, v=>{v.types.find(t=>t.name==="Tree").cases.find(c=>c.name==="branch").fields[0].type.arguments[0].id="lean:Recursive.Scalars";}
		, v=>{v.types.find(t=>t.name==="Envelope").fields.find(f=>f.name==="tree").name="notTree";}
	]){const changed=structuredClone(ir);mutate(changed);assert.throws(()=>checkEnvelope(changed));}
	const named={kind: "named",id: "lean:Recursive.Envelope"},bindingId=envelopeSite[0].declaration;
	const m={
		schemaVersion: 4
		, profile: "native-library-v1"
		, pointerBits: 64
		, bindingIr: ir
		, exports: [{name: "Recursive.envelope",bindingId,symbol: "call_lean"}]
		, copiedGraph: {exports: [{bindingId,symbol: "call",parameters: [named],result: named}]}};
	assert.deepEqual(envelopeModel(m,routes[0]),{sites: envelopeSite,symbol: "call_lean"});assert.throws(()=>envelopeModel(m,routes[1]));
	m.copiedGraph.exports[0].parameters=[];assert.throws(()=>envelopeModel(m,routes[0]));
});
test("only the candidate caller's startup input is supplied; all its assertions survive",async()=>{
	for(const [host,{app}] of Object.entries(envelopeHosts))
{
		const orig=await readFile(new URL("./fixtures/structured-types/"+app,import.meta.url)),needle=host==="dotnet"?"WIDE_ARGUMENTS":"json_decode(file_get_contents(__DIR__ . '/request.json'), true, 512, JSON_THROW_ON_ERROR)";
		for(const route of routes)
{
			const cooked=envelopeCaller(host,orig,route).toString(),parts=orig.toString().split(needle);assert.equal(parts.length,2);
			const replacement=host==="dotnet"?Array.from({length: 255},(_,i)=>i).join(", "):"['path' => '"+route+"']";
			assert.equal(cooked,parts[0]+replacement+parts[1]);assert.throws(()=>envelopeCaller(host,Buffer.from(cooked),route));
}
}
});
test("both hosts must report identical field, cycle, and recovery results after relocation",()=>{
	const clone=structuredClone;
	for(const [host,original,count] of [["dotnet",dotnet,685],["php-native",php,1457]])
{
		const client={archive: digest("7")
		, observations: [original,envelopeBoundary].map((out,i)=>({
			id: ["original","boundary"][i]
			, source: digest(String(i)),...host==="dotnet"?{original: out,relocated: out}:{cold: {weak: out,strict: out},relocated: {weak: out,strict: out}}
		}))};
		assert.equal(envelopeObserved(host,client).checks,count);
		for(const missing of envelopeBoundary.trimEnd().split("\n"))
{
			const shortened=envelopeBoundary.replace(missing+"\n","");assert.throws(()=>envelopePair(host,[[original,original],[shortened,shortened]]));
}
		const moved=clone(client);
		if(host==="dotnet")moved.observations[1].relocated="";else moved.observations[1].relocated.strict="";
		assert.throws(()=>envelopeObserved(host,moved));const bad=clone(client);bad.observations.reverse();assert.throws(()=>envelopeObserved(host,bad));
}
	for(const lost of ["1457","35","librecursive.so","true"])assert.throws(()=>envelopePair("php-native",[[php.replace(lost,"0"),php.replace(lost,"0")],[envelopeBoundary,envelopeBoundary]]));
});

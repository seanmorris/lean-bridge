/** @file Reject direct scalar results, erased callback bounds and unrelated export coverage as callback Fin evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {callbackFinReviewedIr} from "./callback-fin-fixture.mjs";
import {managedCallbackFinContract,managedCallbackSubtypeContract} from "../../scripts/lib/candidate-managed-callback-fin.mjs";
import {checkCallbackMavenMirror,localCallbackMavenTools} from "../../scripts/lib/candidate-callback-maven-mirror.mjs";
import {mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

test("only the frozen author helper's named Central mirror is redirected",async()=>{
	const original=await readFile(new URL("./type-corpus-jvm-tools.mjs",import.meta.url),"utf8"),central="https://repo.maven.apache.org/maven2";
	const changed=localCallbackMavenTools(original,"/tmp/test & seed");
	assert.ok(changed.includes("<mirrorOf>*</mirrorOf><url>file:///tmp/test%20&amp;%20seed</url>"));
	assert.equal(changed.replace("file:///tmp/test%20&amp;%20seed",central),original);
	assert.throws(()=>localCallbackMavenTools(original+central,"/tmp/seed"));
	assert.throws(()=>localCallbackMavenTools(original.replace(central,"file:///ambient"),"/tmp/seed"));
});
test("a bootstrap mirror cannot seed the release under test or omit the pinned runtime",async()=>{
	const root=await mkdtemp(join(tmpdir(),"lb-mirror-test-"));
	try
{
		await assert.rejects(checkCallbackMavenMirror(root),{code: "ENOENT"});
		await mkdir(join(root,"org/leanbridge"),{recursive: true});
		await assert.rejects(checkCallbackMavenMirror(root),/cannot supply the component/);
} finally
{await rm(root,{recursive: true});}
});

test("both Fin directions belong to the declared callbacks, not just the enclosing function",()=>{
	const original=callbackFinReviewedIr(),facts=managedCallbackFinContract(original);assert.equal(facts.counter.result.bound,"10");assert.equal(facts.visit.parameters[0].bound,"5");
	for(const key of ["counter","visit","scaler"])
{
		const ir=structuredClone(original),decl=ir.declarations.find(d=>d.id==="lean:ReviewedCallbacks."+key);
		const type=ir.types.find(t=>t.id===(key==="visit"?decl.parameters[0]:decl.result).type.id);
		decl.source.extensions["lean-lang.org/refinements"]=type.source.extensions["lean-lang.org/refinements"];
		delete type.source.extensions["lean-lang.org/refinements"];
		assert.throws(()=>managedCallbackFinContract(ir));
}
});
test("reversed bounds or an extra host-produced Fin reply cannot satisfy this witness",()=>{
	const ir=callbackFinReviewedIr(),d=ir.declarations.find(x=>x.id==="lean:ReviewedCallbacks.counter"),type=ir.types.find(t=>t.id===d.result.type.id);
	type.source.extensions["lean-lang.org/refinements"]={parameters: [{kind: "fin",bound: "10"}],result: null};assert.throws(()=>managedCallbackFinContract(ir));
	const more=callbackFinReviewedIr();more.declarations.push({id: "lean:ReviewedCallbacks.three"});assert.throws(()=>managedCallbackFinContract(more));
});
test("Fin, callback subtype and direct subtype result are distinct requirements",()=>{
	assert.throws(()=>managedCallbackSubtypeContract(callbackFinReviewedIr()));
});

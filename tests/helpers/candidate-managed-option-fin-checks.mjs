/** @file Require locked Maven inputs for the optional bounded result. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {generateCopiedDotnetPackage} from "../../src/backends/dotnet/copied-values.mjs";
import {generateCopiedJvmKotlinPackage} from "../../src/backends/jvm/copied-kotlin.mjs";
import {generateCopiedPhpPackage} from "../../src/backends/php/copied-values.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {lockedMavenRecord,readMavenLock,verifyMavenSeedMembers} from "../../scripts/lib/candidate-jvm-maven-prerequisites.mjs";
import {optionRepliesReview,optionReplyContract} from "../../scripts/lib/candidate-fin-option-replies.mjs";
import {replyHosts,replyPins,replyOutputs,managedReplyObserved} from "../../scripts/lib/candidate-managed-option-fin.mjs";

test("offline Maven accepts only the locked prerequisite bytes, never a component from another build",async()=>{
	const real=lockedMavenRecord(await readMavenLock());assert.equal(Object.keys(real.files).length,460);
	const file="org/thirdparty/example/1/example-1.jar",bytes=Buffer.from("third-party input");
	const pack=p=>createDeterministicTarGzFromFiles({sourceDateEpoch: 1,files: [{path: "repository/"+p,mode: 0o644,bytes}]});
	const sample=p=>({sha256: sha256(pack(p)),files: {[p]: {bytes: bytes.length,sha256: sha256(bytes)}}});
	const archive=pack(file),record=sample(file);assert.deepEqual(verifyMavenSeedMembers(archive,record).get(file),bytes);
	assert.throws(()=>verifyMavenSeedMembers(archive,real));assert.throws(()=>verifyMavenSeedMembers(archive,{...record,files: {}}));
	assert.throws(()=>verifyMavenSeedMembers(archive,{...record,files: {[file]: {bytes: bytes.length,sha256: sha256("stale")}}}));
	const own="org/leanbridge/finreplies/1/finreplies-1.jar";assert.throws(()=>verifyMavenSeedMembers(pack(own),sample(own)));
});
test("all four public APIs take an application callback; its result, not the outer Nat, carries the bound",()=>{
	const ir=optionRepliesReview();assert.equal(sha256(canonicalJson(ir)),replyPins.review);
	const contract=optionReplyContract(ir);assert.equal(contract.direction,"application-to-lean");
	const jvm=generateCopiedJvmKotlinPackage(ir),apis={
		dotnet: generateCopiedDotnetPackage(ir)["src/LeanBridge.Finreplies/Api.cs"]
		, java: jvm["src/main/java/org/leanbridge/finreplies/Api.java"]
		, kotlin: jvm["src/main/kotlin/org/leanbridge/finreplies/kotlin/Api.kt"]
		, "php-native": generateCopiedPhpPackage(ir)["src/Api.php"]};
	for(const [host,api] of Object.entries(apis))
{
		const read=n=>readFileSync(new URL("../fixtures/candidate-managed-option-fin/"+n+"."+replyHosts[host].ext,import.meta.url),"utf8");
		const valid=read("valid"),boundary=read("bounds");
		for(const s of [api,valid,boundary])for(const name of Object.keys(contract.calls))assert.ok(s.toLowerCase().includes(name),host+": "+name);
		for(const s of [valid,boundary])assert.ok(s.includes(contract.calls.wide.bound));
		assert.ok(valid.includes(replyOutputs[0].trim()));assert.ok(boundary.includes(replyOutputs[1].trim()));
}
	const cb=ir.types.find(t=>t.id===contract.calls.wide.callback);
	cb.source.extensions["lean-lang.org/refinements"].result.arguments[0].bound="5";
	assert.throws(()=>optionReplyContract(ir));
});
test("refusal without recovery, a different relocated output, or unchecked strict PHP cannot qualify",()=>{
	for(const h of Object.keys(replyHosts))
{
		const php=h==="php-native",record={archive: "sample",checks: 14
		, observations: replyOutputs.map((s,i)=>({id: i?"boundary":"original",
			...(php?{cold: {weak: s,strict: s},relocated: {weak: s,strict: s}}:{original: s,relocated: s})}))};
		assert.equal(managedReplyObserved(h,record).checks,14);
		if(php)record.observations[1].relocated.strict="";else record.observations[1].relocated="option-fin-bounds:6-refused\n";
		assert.throws(()=>managedReplyObserved(h,record));
}
});

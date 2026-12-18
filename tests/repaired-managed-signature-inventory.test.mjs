/** @file Verify installed coverage for managed callable signatures. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {originalManagedControl} from "../scripts/lib/managed-signature-controls.mjs";
import {managedSignatureFacts,relocatedBuildFacts} from "../scripts/lib/relocated-build-facts.mjs";
import {checkManagedSignatureApplication,readManagedSignatureControl,managedSignatureControlReceipts,installedManagedSignatures,managedSignatureInstallPins,managedSignaturePositions} from "../scripts/lib/repaired-managed-signature-inventory.mjs";
const bytes=s=>readFile(new URL("../docs/evidence/package-repair-f3376a0/managed-"+s+"-install-controls.json",import.meta.url));
test("relocation leaves every package fact comparable, including newly recorded fields",()=>{
	const first={author: "a".repeat(64),output: "b".repeat(64),pass: "first",archive: "one",extra: {runtime: "v1"}};
	const second={...first,author: "c".repeat(64),output: "d".repeat(64),pass: "second"};
	assert.deepEqual(managedSignatureFacts(first),managedSignatureFacts(second));
	assert.notDeepEqual(relocatedBuildFacts(first),relocatedBuildFacts(second));
	assert.deepEqual(relocatedBuildFacts(first),{pass: "first",archive: "one",extra: {runtime: "v1"}});
	assert.notDeepEqual(managedSignatureFacts(first),managedSignatureFacts({...second,extra: {runtime: "v2"}}));
	for(const change of [{author: undefined},{output: "bad"},{output: first.author},{pass: "third"}])
		assert.throws(()=>managedSignatureFacts({...first,...change}),{code: "ERR_ASSERTION"});
});
for(const suite of Object.keys(managedSignatureControlReceipts))test(suite+" controls authenticate original packages, stock resolutions and both installed callers",async()=>{
	const h=await originalManagedControl(suite),b=await bytes(suite);
	for(const g of ["dotnet","jvm"])
{
		const real=readManagedSignatureControl(b,suite,g,h),p=g==="jvm"?"kotlin":"dotnet",client=r=>r.application.installs[1].clients[p],run=r=>checkManagedSignatureApplication(suite,g,h,"control",r);
		assert.throws(()=>readManagedSignatureControl(Buffer.concat([b,Buffer.from(" ")]),suite,g,h));
		for(const change of [
			r=>r.producer.job++
			, r=>r.application.product=r.producer.log
			, r=>r.application.installs.reverse()
			, r=>r.application.installs[0].archives[0].bytes++
			, r=>client(r).results.pop()
			, r=>client(r).results[0].relocated="not the public output"
			, r=>{if(g==="jvm")client(r).results[0].resolution.closure={};else client(r).results[0].receipt="0".repeat(64);}
			, r=>{if(g==="jvm")client(r).results[1].source=client(r).results[0].source;else client(r).results[1].resolved.compile="lib/other.dll";}
			, r=>{if(suite==="defaults")client(r).negative.lines.pop();else client(r).negative={exit: 1};}
		]){const bad=structuredClone(real);change(bad);assert.throws(()=>run(bad));}
}
});
const file=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
test("the combined repaired ledger does not accept overlap with another suite",async()=>{
	const ids=await installedManagedSignatures(file,new Set());assert.equal(new Set(ids).size,ids.length);assert.ok(ids.length>=8);
	await assert.rejects(installedManagedSignatures(file,new Set([ids[0]])),/already counted/u);
});
for(const [suite,groups] of Object.entries(managedSignatureInstallPins))for(const group of Object.keys(groups))test(suite+" "+group+" requires the repaired package and original and boundary public calls on each route",async()=>{
	const h=await originalManagedControl(suite),control=readManagedSignatureControl(await bytes(suite),suite,group,h);
	const r=JSON.parse(await file("managed-"+suite+"-"+group+"-installs.json")),origin=r.repaired.producer;
	const profile=group==="jvm"?"kotlin":"dotnet",call=x=>x.application.installs[1].clients[profile];
	const check=x=>managedSignaturePositions(suite,group,h,{control,repaired: x},origin,new Set());
	assert.deepEqual(check(r.repaired),r.positions);
	for(const change of [
		x=>x.producer.hosted.upload++
		, x=>x.producer.rows[1].builds[0].tree=x.producer.rows[0].tree
		, x=>call(x).results.pop(),x=>call(x).results[0].relocated="missing"
		, x=>{if(group==="jvm")call(x).results[0].resolution.closure={};else call(x).results[0].resolved.feed="online";}
		, x=>{if(suite==="defaults")call(x).negative.lines.pop();else x.application.installs[1].archives=x.application.installs[0].archives;}]){
		const bad=structuredClone(r.repaired);change(bad);assert.throws(()=>check(bad));
		}
});

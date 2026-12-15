/** @file A fixture, class of returns, or green CI job is not a substitute for these exact installed fields. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {addNugetPacketFields,nugetPacketKeys} from "../../scripts/lib/candidate-nuget-packet-cells.mjs";
import {addPortablePacketFields,portablePacketKeys,addPortableRecursiveFields,portableRecursiveFieldKeys} from "../../scripts/lib/candidate-portable-packet-cells.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockClrInstall,clrPacketControls,repairedClrPacketCases,installedStockClrPacketPositions} from "../../scripts/lib/stock-clr-packet-installs.mjs";
import {installedRepairedClrIterators,installedRepairedJvmIterators,repairedManagedIteratorKeys} from "../../scripts/lib/repaired-managed-iterator-installs.mjs";
import {installedRepairedClrHostFields,repairedClrHostFieldKeys} from "../../scripts/lib/repaired-clr-host-field-keys.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
const packetReceipt=(suite,kind)=>JSON.parse(readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/nuget-packets-"+suite+"-"+kind+".json",import.meta.url)));
test("both concrete repaired CLR host fields require their own stock install and rejection of the wrong generic receiver",()=>{
	const control=read("clr-host-fields"),old=JSON.parse(control),raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/nuget-host-field-installs.json",import.meta.url));
	const ids=installedRepairedClrHostFields(control,raw,new Set());assert.deepEqual(ids,["ordinary-source","reviewed-ir"].map(r=>"dotnet/host-object/"+r+"/field"));
	assert.throws(()=>installedRepairedClrHostFields(control,raw,new Set(ids)),/already counted/u);
	for(const edit of [
		r=>{r.stock.reviewed=r.stock.ordinary;}
		, r=>{r.stock.ordinary.resolved.feed="public";}
		, r=>{r.stock.reviewed.negative="CS0227";}
		, r=>{r.stock.ordinary.outputs["LeanBridge.Workshop.dll"].sha256=r.stock.ordinary.archive;}
		, r=>{r.stock.reviewed.relocated="";},r=>{r.hosted.run=old.hosted.run;}]){
		const r=JSON.parse(raw);edit(r);assert.throws(()=>repairedClrHostFieldKeys(old,r,new Set()));
		}
});
test("two repaired iterator signatures require the second runner, both cold roots and both C# moves",()=>{
	const control=read("clr-immediate"),old=JSON.parse(control),raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/nuget-iterator-installs.json",import.meta.url));
	const ids=installedRepairedClrIterators(control,raw,new Set());assert.deepEqual(ids,["ordinary-source","reviewed-ir"].map(r=>"dotnet/iterator/"+r+"/signature"));
	assert.throws(()=>installedRepairedClrIterators(control,raw,new Set(ids)),/already counted/u);
	for(const edit of [
		r=>{r.replay.run=r.result.hosted.run;}
		, r=>{delete r.result.reinstalled["reviewed-ir"];}
		, r=>{const ts=r.result.routes["ordinary-source"].trials;ts[1].compiler.author=ts[0].compiler.author;}
		, r=>{r.result.routes["ordinary-source"].trials[0].semantic.install.relocated.boundary={};}]){
		const copy=JSON.parse(raw);edit(copy);copy.replay.receipt=sha256(canonicalJson(copy.result));assert.throws(()=>repairedManagedIteratorKeys(old,copy,new Set(),"nuget"));
		}
});
test("four repaired iterator signatures require two independent stock JVM callers on each authoring route",()=>{
	const control=read("jvm-immediate"),old=JSON.parse(control),raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/maven-iterator-installs.json",import.meta.url));
	const ids=installedRepairedJvmIterators(control,raw,new Set());
	assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(r=>["java","kotlin"].map(p=>p+"/iterator/"+r+"/signature")));
	assert.throws(()=>installedRepairedJvmIterators(control,raw,new Set([ids[3]])),/already counted/u);
	for(const edit of [
		r=>{delete r.reinstalled["reviewed-ir"].relocated.Kotlin;}
		, r=>{r.routes["ordinary-source"].trials[1].compiler.output=r.routes["reviewed-ir"].trials[0].compiler.output;}
		, r=>{r.routes["ordinary-source"].trials[0].compiler.archives.find(x=>x.path.endsWith(".pom")).sha256="0".repeat(64);}
		, r=>{r.reinstalled["ordinary-source"].runtimeModules.push("jdk.compiler");}]){
		const copy=JSON.parse(raw);edit(copy.result);copy.replay.receipt=sha256(canonicalJson(copy.result));
		assert.throws(()=>repairedManagedIteratorKeys(old,copy,new Set(),"maven"));
		}
});
test("repaired packet ledger requires both pinned controls and both pinned installs; credit is atomic",async()=>{
	const bytes=name=>readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
	const expected=["alias","list","variant"].flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>"dotnet/"+s+"/"+r+"/field")).sort();
	assert.deepEqual((await installedStockClrPacketPositions(bytes,new Set())).sort(),expected);
	const occupied=new Set([expected.at(-1)]);
	await assert.rejects(installedStockClrPacketPositions(bytes,occupied),/already counted/u);
	assert.deepEqual([...occupied],[expected.at(-1)]);
	for(const s of ["aliases","variants"])for(const k of ["control","installs"])
{
		const file="nuget-packets-"+s+"-"+k+".json";
		await assert.rejects(installedStockClrPacketPositions(name=>name===file?bytes(name).subarray(1):bytes(name),new Set()),
			err=>err.code==="ERR_ASSERTION"&&err.message.split("\n")[0]===file);
}
});
test("repaired NuGet packet credit rejects substituted artifacts, build reuse and missing relocated executions",()=>{
	const control=packetReceipt("aliases","control"),result=packetReceipt("aliases","installs");
	const ids=repairedClrPacketCases(control,result,new Set());
	assert.deepEqual(ids,["dotnet/alias/ordinary-source/field","dotnet/alias/reviewed-ir/field"]);
	assert.throws(()=>repairedClrPacketCases(control,result,new Set([ids[0]])),/already counted/u);
	for(const edit of [
		r=>{r.upload=control.upload;}
		, r=>{r.captures.second[0]=r.captures.first[0];}
		, r=>{r.captures.second[0].author=r.captures.first[0].author;}
		, r=>{r.stock["reviewed-ir"]=r.stock["ordinary-source"];}
		, r=>{r.originals.first.launches["ordinary-source"].launches.pop();}
		, r=>{r.stock["ordinary-source"].relocated="";}
	]){
		const copy=structuredClone(result);edit(copy);
		assert.throws(()=>repairedClrPacketCases(control,copy,new Set()));
	}
});
for(const [suite,digest] of Object.entries(clrPacketControls))
	test(suite+" stock NuGet control binds resolver, package, caller and both runtime launches",()=>{
		const raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/nuget-packets-"+suite+"-control.json",import.meta.url));
		assert.equal(sha256(raw),digest);
		const r=JSON.parse(raw),prior=JSON.parse(read("nuget-packet-fields"));
		assert.equal(r.mode,"--control");assert.equal(r.product,prior.candidate);
		assert.deepEqual(r.rows,prior.suites[suite].rows);
		assert.throws(()=>repairedClrPacketCases(r,r,new Set()));
		for(const row of r.rows)
		{
			const stock=r.stock[row.path];checkStockClrInstall(suite,row,stock);
			for(const mutate of [
				x=>{x.archive=r.stock[r.rows.find(other=>other.path!==row.path).path].archive;}
				, x=>{x.resolved.feed="public";}
				, x=>{x.caller="unrelated";}
				, x=>{x.deployment={};}
				, x=>{x.relocated="";}
			]){
				const copy=structuredClone(stock);mutate(copy);
				assert.throws(()=>checkStockClrInstall(suite,row,copy));
			}
		}
	});
test("only six installed recursive fields qualify; repeated routes or callers cannot fill another cell",()=>{
	const name="portable-recursive-field",want=["python","ruby","rust"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/recursive/"+r+"/field")).sort();
	const m=new Map();assert.equal(addPortableRecursiveFields(m,ledger,read),6);assert.deepEqual([...m.keys()].sort(),want);
	const conflict=new Map([[want.at(-1),"prior"]]);assert.throws(()=>addPortableRecursiveFields(conflict,ledger,read));assert.deepEqual([...conflict],[[want.at(-1),"prior"]]);
	for(const change of [
		r=>{r.suites.recursive.fields[0].member="child";}
		, r=>{delete r.hosted.uploads["recursive-second-reviewed-ir"];}
		, r=>{r.suites.recursive.records["ordinary-source"].first.trial.clients.ruby[0].observations.pop();}
		, r=>{r.suites.recursive.records["reviewed-ir"].second.trial.clients.rust[0].probes.errors[1].code="E0432";}]){
		const r=JSON.parse(read(name));change(r);assert.throws(()=>portableRecursiveFieldKeys(r));
		}
	assert.throws(()=>portableRecursiveFieldKeys(JSON.parse(read("portable-packet-fields"))));
});
const suites=[
	[
		"nuget-packet-fields"
		, "nugetPacketFields"
		, addNugetPacketFields
		, nugetPacketKeys
		, ["dotnet"]
		, [
			r=>{r.suites.aliases.originals.second.launches["reviewed-ir"].launches[1].stdout="";}
			, r=>{r.suites.variants.originals.first.launches["ordinary-source"].sdkList.stdout="installed SDK";}
			, r=>{r.suites.variants.originals.second.launches["ordinary-source"].receipt=r.suites.aliases.rows[0].receipt;}
			, r=>{delete r.hosted.uploads["aliases-first"];}
		]
	]
	, [
		"portable-packet-fields"
		, "portablePacketFields"
		, addPortablePacketFields
		, portablePacketKeys
		, ["python","ruby","rust"]
		, [
			r=>{r.suites.variants.records["ordinary-source"].first.trial.clients.rust[0].probes.errors[0].code="E0432";}
			, r=>{r.suites.aliases.records["reviewed-ir"].second.trial.clients.python.pop();}
			, r=>{r.suites.variants.fields.pop();}
			, r=>{r.suites.aliases.records["ordinary-source"].second.trial.clients.ruby[0].observations[1].outputs[1]="";}
			, r=>{delete r.hosted.uploads["variants-second-ordinary-source"];}
		]
	]
];
for(const [name,id,add,check,hosts,changes] of suites)
{
	test(name+" grants only the exact expected field keys; duplicate ledger entries roll back",()=>{
		const wanted=hosts.flatMap(h=>["alias","list","variant"].flatMap(s=>["ordinary-source","reviewed-ir"].map(p=>[h,s,p,"field"].join("/")))).sort();
		const m=new Map();assert.equal(add(m,{},()=>assert.fail()),0);assert.equal(add(m,ledger,read),wanted.length);assert.deepEqual([...m.keys()].sort(),wanted);
		const partial=new Map([[wanted.at(-1),"existing"]]);assert.throws(()=>add(partial,ledger,read));assert.deepEqual([...partial],[[wanted.at(-1),"existing"]]);
	});
	test(name+" rejects incomplete installs, unverifiable originals and repinned edits",()=>{
		for(const change of changes)
{const r=JSON.parse(read(name));change(r);assert.throws(()=>check(r));}
		const r=JSON.parse(read(name));r.log="e".repeat(64);const b=Buffer.from(canonicalJson(r));
		const m=new Map();assert.throws(()=>add(m,{...ledger,[id]: {...ledger[id],log: r.log,sha256: sha256(b)}},()=>b));assert.equal(m.size,0);
	});
}

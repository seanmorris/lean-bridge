/** @file Bind C# host fields to the exact packages from independent builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {hostRecordInputs,recordFieldLanes} from "../../scripts/lib/candidate-host-record-inputs.mjs";
import {checkClrFieldContract} from "../../scripts/lib/candidate-clr-field-archive.mjs";
import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
import {checkManagedHostFieldBuilds} from "../../scripts/lib/repaired-managed-host-field-build.mjs";
import {sha256} from "../../src/capsule/node.mjs";
const product=process.env.LEAN_BRIDGE_FIELD_INPUT_PRODUCT??corpusCandidate;assert.ok([workshopPackageProduct,corpusCandidate].includes(product));
const read=p=>execFileSync("git",["show",product+":"+p],{cwd: process.env.LEAN_BRIDGE_FIELD_INPUT_CHECKOUT??new URL("../../",import.meta.url)});
test("host-field credit requires independent compiler roots for the exact packages the C# callers installed",()=>{
	const trials=["first","second"].map(pass=>{
		const captures={},packs={};
		for(const route of ["ordinary","reviewed"])
{
			const pack=Object.fromEntries(["tree","binding","receipt","runtime","archive"].map(k=>[k,sha256(route+k)]));packs[route]=pack;
			captures[route]={...pack,product: workshopPackageProduct,route,pass,cache: {policy: "off",directory: null},config: sha256(route+"cfg"),manifest: sha256(route+"manifest"),author: sha256(route+pass+"author"),output: sha256(route+pass+"out"),review: route==="ordinary"?null:sha256("review")};
}
		return {pass,packs,captures};
	});
	checkManagedHostFieldBuilds(trials);
	const maven=structuredClone(trials);
	for(const t of maven)for(const route of ["ordinary","reviewed"])
{
		const p=t.packs[route],c=t.captures[route];delete p.archive;delete c.archive;
		p.jar=sha256(route+"jar");p.pom=sha256("external pom");p.artifacts=[{sha256: p.jar},{sha256: p.pom}];c.artifacts=structuredClone(p.artifacts);
}
	checkManagedHostFieldBuilds(maven,"maven");
	for(const edit of [t=>{t[1].captures.reviewed.artifacts.pop();},t=>{t[1].captures.ordinary.artifacts[1].sha256=t[0].packs.ordinary.jar;},t=>{t[1].packs.reviewed.jar=t[1].packs.ordinary.jar;}])
{
		const c=structuredClone(maven);edit(c);assert.throws(()=>checkManagedHostFieldBuilds(c,"maven"));
}
	for(const edit of [t=>{t[1].captures.ordinary.author=t[0].captures.ordinary.author;},t=>{t[1].captures.reviewed=t[1].captures.ordinary;},t=>{t[0].packs.ordinary.archive=t[0].packs.reviewed.archive;},t=>{t[1].captures.reviewed.cache.policy="use";}])
{
		const c=structuredClone(trials);edit(c);assert.throws(()=>checkManagedHostFieldBuilds(c));
}
});
test("seven original field callers have independent review pins, including both supported CPython builds",()=>{
	const hosts=[];for(const name of Object.keys(recordFieldLanes))
{
		const r=hostRecordInputs(name,read);hosts.push(...Object.keys(r.clients));assert.match(r.reviewedInput,/^[0-9a-f]{64}$/u);
		assert.deepEqual(Object.keys(r.history),name==="python"?["cp311","cp312"]:["default"]);
}
	assert.deepEqual(hosts.sort(),["dotnet","java","kotlin","php-native","python","ruby","rust"]);assert.equal(new Set(hosts).size,7);
});
test("an edited caller, substituted negative test or a review regenerated with a new hash is not an input match",()=>{
	for(const mutate of [
		(p,b)=>p.endsWith("Program.cs")?Buffer.concat([b,Buffer.from("\n// substituted")]):b
		, (p,b)=>p.endsWith("WrongMeter.cs")?Buffer.from("not the original negative check"):b
		, (p,b)=>p.endsWith("reviewed.execution.json")?Buffer.from(JSON.stringify({...JSON.parse(b),reviewedSourceSha256: "0".repeat(64)})):b
	])assert.throws(()=>hostRecordInputs("dotnet",p=>mutate(p,read(p))));
});
test("a copied value, a field of the wrong host, or an unowned result cannot stand in for the CLR field",()=>{
	const field=name=>({name,mutability: "immutable",type: {kind: "named",id: "host:meter.Box"}});
	const model={schemaVersion: 4
	, types: [{id: "lean:Gauge.Pair",kind: "record",representation: "owned",aggregate: {ownership: "lease"},fields: ["lead","sample","sequence","spare"].map(field)}
		, {id: "host:meter.Box",kind: "resource",representation: "identity",host: {targets: ["dotnet"]}}]
		, declarations: [{source: {declaration: "Gauge.flip"},parameters: [{ownership: "borrow"}],result: {ownership: "lease"}}]};
	assert.deepEqual(checkClrFieldContract(model).fields,["lead","spare"]);
	for(const change of [
		r=>{r.types[0].fields[0].type={kind: "primitive",name: "nat"};}
		, r=>{r.types[0].fields[3].type.id="other";}
		, r=>{r.types[1].host.targets=["jvm"];}
		, r=>{r.declarations[0].result.ownership="borrow";}]){
		const r=structuredClone(model);change(r);assert.throws(()=>checkClrFieldContract(r));
		}
});

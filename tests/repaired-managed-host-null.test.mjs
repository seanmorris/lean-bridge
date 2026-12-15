/** @file Distinguish managed host nulls from absent optional values. */
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostNullArities,hostNullProjection,hostNullReviewedIr} from "./helpers/host-null-fixture.mjs";
import {relocatedJvmClasspath} from "../scripts/lib/repaired-jvm-recursive-installs.mjs";
import {checkNativeNullParity} from "../scripts/lib/repaired-native-null-parity.mjs";
import {checkManagedNullCapture,qualifyManagedNullReplay,repairedManagedNullJobs,repairedManagedNullPins,installedManagedNullReceipt} from "../scripts/lib/repaired-managed-null-inventory.mjs";

const prior=async group=>JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/"+group+"-host-null-hosted.json",import.meta.url)));
const digest=v=>sha256(canonicalJson(v));
test("HostNull packages share the same native payload across installers and after relocation",async()=>{
	const names=["jvm-host","dotnet-host","php-native","scripting-host","systems-host"];
	const records={};
	for(const host of names)
	{
		const name=host+"-null.json";
		records[name]=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/"+name,import.meta.url)));
	}
	checkNativeNullParity(records);
	const wrong="0".repeat(64);
	for(const [index,route] of ["ordinary","reviewed"].entries())
	{
		for(const alter of [
			({cli})=>{cli.libraries["native/linux-x64/libleanshared.so"]=wrong;}
			, ({cli})=>{cli.packages[0].runtimeIdentity=wrong;}
			, ({script})=>{script.resolver.packages[1].runtimeIdentity=wrong;}
			, ({script})=>{script.inputs["tests/fixtures/onboarding/host-null/HostNullDemo.lean"]=wrong;}
			, ({sdk})=>{sdk.packages.rust.runtime=wrong;}
			, ({sdk})=>{sdk.packages.cpp.libraries["lib/libhost_null_demo.so"]=wrong;}
			, ({sdk})=>{delete sdk.packages["wit-wasi"].libraries["lib/libwasmtime.so"];}
			, ({sdk})=>{sdk.local.cmake.results["c/config"].relocated.selected["lib/liblean_bridge_native.so"]=wrong;}
			, ({sdk})=>{sdk.local.cmake.results["wit-wasi/pkg-config"].installed.selected["lib/libwasmtime.so"]=wrong;}
		]){
			const copy=structuredClone(records);
			alter({
				cli: copy["php-native-null.json"].rows[index]
				, script: copy["scripting-host-null.json"].rows[index]
				, sdk: copy["systems-host-null.json"].records[route]
			});
			assert.throws(()=>checkNativeNullParity(copy),{code: "ERR_ASSERTION"});
		}
	}
	records["scripting-host-null.json"].rows[1].reviewSha=wrong;
	assert.throws(()=>checkNativeNullParity(records),{code: "ERR_ASSERTION"});
});
for(const group of Object.keys(repairedManagedNullPins))test(group+" counts only its independently installed repaired archives",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/"+group+"-host-null.json",import.meta.url)),record=JSON.parse(raw);
	const ids=await installedManagedNullReceipt(raw,group,new Set()),origin={...repairedManagedNullJobs[group],log: repairedManagedNullPins[group].log};
	assert.equal(ids.length,group==="jvm"?20:10);assert.equal(ids.length,new Set(ids).size);
	await assert.rejects(installedManagedNullReceipt(raw,group,new Set([ids[0]])));
	for(const change of [
		r=>{r.hosted.run++;}
		, r=>{r.rows[1].archive=r.rows[0].archive;}
		, r=>{r.rows[1].builds[0].capture=r.rows[0].builds[0].capture;}
		, r=>{const local=r.rows[0].local;(local.profiles?.kotlin??local).relocated="not run";}]){
		const copy=structuredClone(record);change(copy);await assert.rejects(qualifyManagedNullReplay(copy,group,origin,new Set()));
		}
});
test("relocation keeps the named Maven paths the original Java and Kotlin callers inspect",async()=>{
	const {rows}=await prior("jvm"),paths=rows[0].local.profiles.java.resolved.paths;
	assert.equal(relocatedJvmClasspath(paths),"classes:"+paths.join(":"));assert.equal(relocatedJvmClasspath(),"classes:package.jar:dependencies/*");
	for(const invalid of [[],[paths[0],paths[0]],["../component.jar"],["/tmp/component.jar"],["x/y.jar:bad"],["x/*.jar"]])assert.throws(()=>relocatedJvmClasspath(invalid));
});
for(const group of ["jvm","dotnet"])test(group+" requires two independent compiler roots and the exact nullable fixture and configuration",async()=>{
	const r=await prior(group),review=hostNullReviewedIr(),jvm=group==="jvm";
	await assert.rejects(qualifyManagedNullReplay(r,group,{...repairedManagedNullJobs[group],log: r.log},new Set()));
	for(const row of r.rows)
{
		const ordinary=row.route==="ordinary";
		const cfg={schemaVersion: 1,modules: ["HostNullDemo"],hostProjections: [hostNullProjection],targets: {[jvm?"maven":"nuget"]: {name: jvm?"org.leanbridge:host-null-demo":"HostNullDemo.Api",version: "1.0.0"}}};
		if(ordinary)Object.assign(cfg,{exports: review.declarations.map(d=>d.source.declaration),arities: hostNullArities});
		const capture={
			route: row.route
			, targets: [jvm?"maven":"nuget"]
			, cache: {policy: "off",directory: null}
			, tree: row.facts.tree
			, binding: row.facts.binding
			, model: row.facts.model
			, receipt: row.facts.receipt
			, runtime: row.runtimeIdentity
			, review: row.embedded.review
			, config: digest(cfg)
			, author: sha256("unit-author")
			, output: sha256("unit-output")};
		const roots=new Set();checkManagedNullCapture(capture,group,row,roots);assert.equal(roots.size,2);
		assert.throws(()=>checkManagedNullCapture(capture,group,row,roots));
		for(const delta of [{config: capture.tree},{review: ordinary?digest(review):null},{cache: {policy: "auto",directory: null}},{output: capture.author},{targets: ["npm"]}])
{
			assert.throws(()=>checkManagedNullCapture({...capture,...delta},group,row,new Set()));
}
}
});

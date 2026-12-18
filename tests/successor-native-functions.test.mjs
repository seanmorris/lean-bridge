/** @file Reject false native callback coverage, missing consumers and providers resolved from old installations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {leasedClosureFieldReviewedIr} from "./helpers/owned-aggregate-fixture.mjs";
import {managedExchangeContract} from "../scripts/lib/candidate-exchange-placements.mjs";
import {checkFunctionsDeployment,functionsHosts,functionsRoutes,functionsTrees} from "../scripts/lib/successor-native-functions.mjs";
import {nativeFunctionPositions} from "../scripts/lib/successor-native-functions-upload.mjs";
import {checkNativeFunctionInstalls} from "../scripts/lib/repaired-native-function-installs.mjs";
import {nativeFunctionControls,repairedNativeFunctionPositions} from "../scripts/lib/repaired-native-function-inventory.mjs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url));
test("a repaired native function receipt must match the successful original upload and independent callers",()=>{
	const dir="docs/evidence/",raw=read(dir+"successor-c601940/native-functions-hosted.json"),control=read(dir+"package-repair-f3376a0/native-functions-install-controls.json");
	const r=JSON.parse(read(dir+"package-repair-f3376a0/native-functions.json")),check=(row,seen=new Set())=>repairedNativeFunctionPositions(raw,control,row,seen);
	const ids=check(r);assert.equal(ids.length,30);assert.throws(()=>check(r,new Set([ids[4]])));
	for(const change of [
		v=>{v.hosted.upload--;}
		, v=>{v.independent.reverse();}
		, v=>{v.independent[1].trial.reoccupied.config.providers={};}
		, v=>{v.roots.second.reviewed=v.roots.first.reviewed;}
	]) {const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));}
});
test("independent historical native SDK installs do not qualify a repair or a substituted observer",()=>{
	const raw=read("docs/evidence/successor-c601940/native-functions-hosted.json"),control=read("docs/evidence/package-repair-f3376a0/native-functions-install-controls.json");
	const old=nativeFunctionControls(raw,control),{rows}=JSON.parse(control);
	assert.throws(()=>repairedNativeFunctionPositions(raw,control,old,new Set()));
	for(const mutate of [
		v=>{v.pop();}
		, v=>{v[0].sources["tariff-ticket-exchange.c"]=old.test;}
		, v=>{v[4].trial.relocated.config.stdout=old.test;}
		, v=>{v[5].trial.reoccupied.pkg.providers["libwasmtime.so"]="installed sdk/lib/libwasmtime.so";}
		, v=>{v[0].trial.archive=v[3].trial.archive;}
	]){
		const copy=structuredClone(rows);mutate(copy);assert.throws(()=>checkNativeFunctionInstalls(old,copy));
	}
});
test("only forwarded function and Ticket callback sites count on both installed author routes",()=>{
	const contract=managedExchangeContract(leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true}));
	const rows=functionsRoutes.flatMap(route=>functionsHosts.map(host=>({route,host,tree: functionsTrees[route],model: sha256(route+"model"),binding: sha256(route+"binding"),receipt: sha256(route),runtime: sha256(host),manifest: sha256(route+host+"manifest"),archive: {path: "archives/tariff-quotes-1.0.0-"+host+".tar.gz",bytes: 50,sha256: sha256(route+host)},contract})));
	const ids=nativeFunctionPositions(rows);assert.equal(ids.length,30);
	assert.ok(ids.includes("wit-wasi/resource/ordinary-source/callback-result"));assert.ok(ids.includes("cpp/callback/reviewed-ir/callback-parameter"));
	assert.ok(ids.every(id=>!id.includes("/field")&&!id.includes("/closure/")));
	for(const change of [
		r=>r.pop()
		, r=>{r[1].host=r[0].host;}
		, r=>{r[3].archive=r[0].archive;}
		, r=>{r[3].runtime=r[1].runtime;}
		, r=>{r[0].contract.application.placements.push("callback/field");}
		, r=>{r[0].contract.resource="lean:Owned.Tariff";}
		, r=>{r[0].receipt=sha256("different");}
	]) {
		const bad=structuredClone(rows);change(bad);assert.throws(()=>nativeFunctionPositions(bad));
	}
});
test("both installed consumers must execute the public app from the moved SDK even after reoccupying its old prefix",()=>{
	const names=["tariff-application-function.c","tariff-ticket-exchange.c","tariff-application-observer.c"];
	const sources=Object.fromEntries(names.map(n=>[n,sha256(read("tests/fixtures/structured-types/"+n))]));
	const libs=["libgmp.so.10","liblean_bridge_native.so","libleanshared.so","libcomponent_00000000000000000000.so","libtariff_quotes_wasmtime.so","libwasmtime.so"];
	const files=Object.fromEntries(libs.map(n=>["lib/"+n,{sha256: sha256(n),bytes: 10}]));
	const output=["expired:1","forward:1","reply:1","nested:1","failure:1","control:1","exchange:42:43","ticket42:1","exchange:71:72","ticket71:1","afterShutdown:0"].join("\n"),stages={};
	const binaries={cmake: sha256("a"),pkgConfig: sha256("b")},methods={};
	for(const [method,id] of Object.entries(binaries))
	{
		methods[method]={output,clientSha256: id};
		for(const stage of ["installed","moved","reoccupied"])
		{
			stages[stage]??={};const prefix=stage==="installed"?"installed sdk":"moved sdk";
			stages[stage][method]={stdout: sha256(output+"\n"),providers: Object.fromEntries(libs.map(n=>[n,{file: prefix+"/lib/"+n,sha256: sha256(n)}]))};
		}
	}
	const row={target: "wit-wasi",methods,output,sources,clientSha256: binaries.pkgConfig,deployment: {stages,binaries,cmakeSha256: sha256("project")}};
	checkFunctionsDeployment(row,{files},read);
	for(const change of [
		r=>{r.deployment.stages.reoccupied.cmake.providers["libwasmtime.so"].file="installed sdk/lib/libwasmtime.so";}
		, r=>{delete r.deployment.stages.installed.cmake;}
		, r=>{delete r.deployment.stages.reoccupied.pkgConfig.providers["libwasmtime.so"];}
		, r=>{r.methods.cmake.output=r.methods.cmake.output.replace("ticket71:1","ticket71:0");}
		, r=>{r.sources["tariff-ticket-exchange.c"]=sha256("other");}
	]) {
		const bad=structuredClone(row);change(bad);assert.throws(()=>checkFunctionsDeployment(bad,{files},read));
	}
});

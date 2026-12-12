/** @file Finite WIT applications need a real original caller and unmodified binaries across each SDK move. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {specializationSelection,specializedApplications} from "../scripts/lib/candidate-specialization.mjs";
import {witSpecialCaller,witSpecialOutput,witSpecialPositions,witSpecialStem,witSpecialTrees} from "../scripts/lib/successor-wit-specializations.mjs";

const sample=()=>Object.entries(witSpecialTrees).map(([route,tree])=>{
	const libs=["libcomponent_01234567890123456789.so","libspecialized.so","liblean_bridge_native.so","libleanshared.so","libspecialized_wasmtime.so","libwasmtime.so"],providers=Object.fromEntries(libs.map(n=>[n,sha256(n)]));
	const trials=[0,1].map(i=>{
		const binary=sha256(route+i+"client");
		const stages=Object.fromEntries(["installed","moved","reoccupied"].map(s=>[s,{binary,stdout: sha256(witSpecialOutput),providers: Object.fromEntries(libs.map(n=>[n,{sha256: providers[n],file: (s==="installed"?"wit-wasi":"wit-wasi-relocated")+"/"+witSpecialStem+"/lib/"+n}]))}]));
		return {author: sha256(route+i+"builder"),consumer: sha256(route+i+"installation"),caller: witSpecialCaller,checks: 2021,stages,binary};
	});
	const contract=sha256(canonicalJson(specializedApplications(specializationSelection(route).expected)));
	return {route,tree,providers,trials,contract,...Object.fromEntries(["model","binding","receipt","manifest","runtime","component"].map(k=>[k,sha256(route+k)])),archive: {path: "archives/"+witSpecialStem+".tar.gz",bytes: 1024,sha256: sha256(route)}};
});
test("only three concrete signatures per author qualify; separately compiled consumer binaries can differ",()=>{
	assert.deepEqual(witSpecialPositions(sample()),["generic","implicit","instance"].flatMap(s=>Object.keys(witSpecialTrees).map(route=>["wit-wasi",s,route,"signature"].join("/"))));
});
test("cold roots, the original caller, actual instance application and relocation all remain mandatory",()=>{
	for(const change of [r=>{r[1].contract=sha256("different instance");},r=>{r[1].tree=r[0].tree;},r=>{r[0].trials[1].author=r[0].trials[0].author;},r=>{r[1].trials[0].checks--;},r=>{r[1].trials[0].caller=sha256("sanity only");},r=>{r[1].trials[1].stages.reoccupied=r[1].trials[1].stages.installed;},r=>{r[0].trials[1].stages.moved.binary=r[0].trials[0].binary;},r=>{delete r[1].providers["libwasmtime.so"];}])
	{const rows=sample();change(rows);assert.throws(()=>witSpecialPositions(rows));}
});

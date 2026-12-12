/** @file Direct fixed Fin bounds do not provide evidence for live bounds or callback positions. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {fixedFinPositions,fixedFinSpec} from "../scripts/lib/successor-fixed-fin-sdk.mjs";
import {checkDirectFinDeclarations,directFinChecks} from "../scripts/lib/candidate-direct-fin.mjs";
import {stockSdkReplaySpec,verifiedNestedSdkPositions} from "../scripts/lib/successor-native-nested-upload.mjs";

const sample=()=>Object.entries(fixedFinSpec.pins).flatMap(([route,tree])=>["c","cpp"].map(profile=>{
	const checks=directFinChecks[profile],name="native-fin-1.0.0-"+profile;
	const libraries=["libcomponent_01234567890123456789.so","libnative_fin.so","liblean_bridge_native.so","libleanshared.so",...profile==="c"?["libnative_fin_gmp.so","libgmp.so.10"]:[]].sort();
	return {path: route==="ordinary"?"ordinary-source":"reviewed-ir",tree,profile,libraries,caller: sha256(fixedFinSpec.caller(route,profile)),sites: ["fin/parameter","fin/result"],checks,stdout: sha256("fin-ok:"+checks+"\n"),archive: {path: "archives/"+name+".tar.gz",bytes: 123,sha256: sha256(name+route)},...Object.fromEntries(["receipt","model","binding","runtime","manifest","header"].map(k=>[k,sha256(route+k)]))};
}));
test("the original C/C++ callers and two author forms cover eight fixed Fin input/result slots",()=>{
	assert.deepEqual(fixedFinPositions(sample()),["c","cpp"].flatMap(h=>["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","result"].map(pos=>[h,"fin",r,pos].join("/")))));
	for(const change of [r=>{r[1].checks=r[0].checks;},r=>{r[3].sites=["dependent/signature"];},r=>{r[2].tree=r[0].tree;},r=>{r[1].caller=r[0].caller;},r=>{r[0].libraries.pop();},r=>{r.pop();}])
	{const rows=sample();change(rows);assert.throws(()=>fixedFinPositions(rows));}
});
test("a live-bound job cannot be substituted for the stock fixed Fin job",async()=>{
	const {scope,lane,trees}=stockSdkReplaySpec("fixed-fin");assert.equal(scope,"successor-stock-fixed-fin");
	await assert.rejects(verifiedNestedSdkPositions({scope,verifier: lane.verifier,trees,product: "c601940973e36c37c08b118f29538180f435b2ae",hosted: {run: 48906829736,job: 150411810203,attempt: 1}},"fixed-fin"),{code: "ERR_ASSERTION"});
});
test("the compiled finite ranges must include zero and a bound larger than a machine word",()=>{
	for(const symbol of ["impossible","succHuge"])
	{
		const ir=fixedFinSpec.review(),item=ir.declarations.find(d=>d.source.declaration==="NativeFin."+symbol);
		item.source.extensions["lean-lang.org/refinements"].parameters[0].bound="1";
		assert.throws(()=>checkDirectFinDeclarations(ir));
	}
});

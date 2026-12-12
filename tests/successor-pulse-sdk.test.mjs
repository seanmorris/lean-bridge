/** @file Keep Task, cancellation and pull-stream relocation evidence separate from unrelated effect signatures. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {pulseBinding,pulseReview} from "../scripts/lib/successor-pulse-contract.mjs";
import {pulseCallers,pulseClient,pulseCmake,pulseOutput,pulsePositions,pulseTrees} from "../scripts/lib/successor-pulse-sdk.mjs";

const rows=()=>["ordinary","reviewed"].flatMap(route=>["c","cpp"].map(h=>{
	const libraries=["liblbc_pulse.so","liblean_bridge_native.so","libleanshared.so"],id=sha256(h+route);
	return {profile: h,path: route==="ordinary"?"ordinary-source":"reviewed-ir",tree: pulseTrees[h][route],receipt: id,archive: {bytes: 200,path: "archives/pulse-1.0.0-"+h+".tar.gz",sha256: id},binding: pulseBinding,runtime: sha256("runtime"),component: id,elaboration: id,header: id,manifest: id,checks: 1,stdout: sha256(pulseOutput[h]),libraries,selected: Object.fromEntries(libraries.map(n=>[n,sha256(n)])),caller: pulseCallers[h],cmake: pulseCmake[h]};
}));
const trial=(r,pass)=>{
	const observe=prefix=>({status: "passed",exit: 0,checks: 1,stdout: r.stdout,selected: r.selected,providers: Object.fromEntries(r.libraries.map(n=>[n,prefix+"/lib/"+n])),search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]});
	const installed=observe("installed sdk"),moved=observe("moved sdk");
	return {binding: r.binding,caller: r.caller,manifest: r.manifest,receipt: r.receipt,archive: r.archive.sha256,unchangedExecutables: true,buildTree: installed,installed: {pkg: installed,config: installed},relocated: {pkg: moved,config: moved},reoccupied: {pkg: moved,config: moved},binaries: {pkg: sha256("pkg"+pass),config: sha256("config"+pass)}};
};
test("both independently specified Pulse author inputs expose the expected stream and error channels",()=>{
	const api=pulseReview(),series=api.declarations.find(d=>d.name==="series");
	assert.equal(series.resultMode,"async-iterator");assert.deepEqual(series.failure.errors,["error:IO.Error","error:AsyncStep.Pulse.series"]);
	assert.deepEqual(series.result.type.arguments.map(t=>t.name),["uint32","string"]);
	assert.deepEqual(api.errors.map(e=>e.payload?.name??null),[null,"string","uint16"]);
	for(const host of ["c","cpp"])
	{
		const c=pulseClient(host,f=>readFileSync(new URL("../"+f,import.meta.url)));assert.equal(sha256(c.caller),pulseCallers[host]);
		assert.throws(()=>pulseClient(host,()=>Buffer.from("smoke only")));
	}
});
test("twelve delivery signatures require both link methods, both cold builds and actual post-move providers",()=>{
	const rr=rows(),ts=Object.fromEntries(["first","second"].map(p=>[p,rr.map(r=>trial(r,p))]));
	assert.deepEqual(pulsePositions(rr,ts),["c","cpp"].flatMap(h=>["async-iterator","cancellation","task"].flatMap(s=>["ordinary-source","reviewed-ir"].map(p=>[h,s,p,"signature"].join("/")))));
	for(const mutate of [s=>{s.second.pop();},s=>{delete s.first[1].reoccupied.config;},s=>{s.second[2].relocated=s.second[2].installed;},s=>{s.second[0].unchangedExecutables=false;}])
	{const bad=structuredClone(ts);mutate(bad);assert.throws(()=>pulsePositions(rr,bad));}
	const fake=structuredClone(rr);fake[2].component="";assert.throws(()=>pulsePositions(fake,ts));
});

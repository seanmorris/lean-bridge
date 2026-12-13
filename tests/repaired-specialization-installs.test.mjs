import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkPortableSpecializationInstalls,portableSpecializationParent} from "../scripts/lib/repaired-portable-specialization-installs.mjs";

const read=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url));
const earlier=await read("candidate-226b7fe8/portable-specializations.json");assert.equal(sha256(earlier),portableSpecializationParent);
for(const [route,pin] of Object.entries({"ordinary-source":"5462bd3d1fc19ea1458b176af2c939486aa9b5a60323172945630adbc305b089","reviewed-ir":"5c7fb87d7530e091978fd4def0564d945469824f762f0ed037dc94dc3e0ebce9"})){
	test(route+" portable applications resolve by package name and exercise the specialized surface",async()=>{
		const parent=JSON.parse(earlier),facts=parent.routes.find(r=>r.route===route);
		const bytes=await read("package-repair-f3376a0/portable-specializations-"+route+"-control.json");assert.equal(sha256(bytes),pin);
		const c=JSON.parse(bytes);assert.deepEqual([c.scope,c.parent,c.route,c.upload,c.candidate],["historical-stock-portable-specializations",portableSpecializationParent,route,parent.hosted.uploads[route].id,parent.candidate]);
		const check=x=>checkPortableSpecializationInstalls(facts,x);check(c.installed);
		for(const change of [v=>v.runs.python.shift(),v=>{v.runs.python[1].resolution.requested=[];},v=>{delete v.runs.rust[0].probes.refused.choose;},
			v=>{v.runs.ruby[0].observations[1].outputs[1]="skip";},v=>v.vendor.packages.pop(),v=>{v.packages[0].artifacts[0].sha256=v.packages[1].artifacts[0].sha256;}]){
			const copy=structuredClone(c.installed);change(copy);assert.throws(()=>check(copy));
		}
	});
}

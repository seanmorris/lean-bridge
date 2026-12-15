/** @file Verify Packet fields through installed release archives. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalPacketControl,checkPacketApplications,repairedPacketEvidence,repairedPacketPositions} from "../scripts/lib/repaired-packet-installs.mjs";
const base=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url),old=originalPacketControl(await readFile(new URL("../candidate-226b7fe8/portable-packet-fields.json",base)));
const ctl=JSON.parse(await readFile(new URL("packet-aliases-control.json",base))),check=c=>checkPacketApplications("aliases",c,old);
test("the earlier alias fields survive clean named resolution and relocation in all four downstream runtimes",()=>{
	assert.equal(sha256(canonicalJson(ctl)),"bd72d3cc989ca766123e0c70d53e124d45313033cb69aba14254760ad443191a");check(ctl);
});
for(const [suite,pin] of Object.entries(repairedPacketEvidence))test(suite+" grants only named installed fields and rejects the same build or control counted twice",async()=>{
	const [control,p,installs]=await Promise.all(["control","producer","installs"].map(async k=>JSON.parse(await readFile(new URL("packet-"+suite+"-"+k+".json",base)))));
	const original=suite==="recursive"?originalPacketControl(await readFile(new URL("../candidate-226b7fe8/portable-recursive-field.json",base)),suite):old;
	const qualify=(r=p,local=installs,existing=new Set())=>repairedPacketPositions(suite,original,control,r,local,pin,existing);
	const ids=qualify();assert.equal(ids.length,suite==="variants"?12:6);assert.ok(ids.every(k=>k.endsWith("/field")));assert.throws(()=>qualify(p,installs,new Set([ids[0]])));
	for(const edit of [
		g=>g.compilations[1].project=g.compilations[0].project
		, g=>{const a=g.compilations[0].archives;if(Array.isArray(a))a.pop();else delete a.cargo;}
		, g=>g.compilations[0].binding=g.compilations[0].project
		, g=>g.sources={}
		, g=>g.trials.reverse()
	]){
		const bad=structuredClone(p);edit(bad.groups["reviewed-ir"]);bad.comparison=sha256(canonicalJson(Object.fromEntries(Object.entries(bad.groups).map(([k,v])=>[k,sha256(canonicalJson(v))]))));assert.throws(()=>qualify(bad));
	}
	assert.throws(()=>qualify(p,control));const swapped=structuredClone(p);swapped.hosted.uploads["reviewed-ir"]=swapped.hosted.uploads["ordinary-source"];assert.throws(()=>qualify(swapped));
});
test("the controls reject substituted packages, a missing Python floor, a generic Rust error, and a caller that breaks after moving",()=>{
	for(const edit of [
		c=>c.routes.pop(),c=>c.routes[1].origin.upload=c.routes[0].origin.upload
		, c=>c.routes[0].applications[0].trials.pop()
		, c=>c.routes[0].applications[1].identities[0].sha256="0".repeat(64)
		, c=>c.routes[0].applications[0].trials[0].resolution.requested=["other==1.0.0"]
		, c=>c.routes[0].applications[1].trials[0].observations[1].outputs=["ok"]
		, c=>c.routes[1].applications[2].trials[0].probes.errors[0].code="E0432"
		, c=>c.routes[1].applications[2].trials[0].resolution.selected["aliases-api-1.0.0"]="0".repeat(64)
		, c=>c.routes[0].receipt.packages[0].artifacts[0].bytes--
	]){
		const bad=structuredClone(ctl);edit(bad);assert.throws(()=>check(bad),undefined,String(edit));
	}
});

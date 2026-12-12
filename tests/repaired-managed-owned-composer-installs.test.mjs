/** @file Controls are real clean installs, not substitutes for a repaired deployment. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkOwnedComposerInstalls} from "../scripts/lib/repaired-managed-owned-composer-installs.mjs";
import {repairedManagedOwnedPositions} from "../scripts/lib/repaired-managed-owned-inventory.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
test("twenty repaired PHP ownership sites need the actual new package uploads and installed applications",async()=>{
	const prod="package-repair-f3376a0/owned-composer",files=["candidate-226b7fe8/owned-native-php",prod+"-install-controls",prod,prod+"-installs"];
	const [old,ctrl,b,f]=await Promise.all(files.map(raw));const check=(fresh,seen=new Set())=>repairedManagedOwnedPositions("php",old,ctrl,b,fresh,seen);
	const ids=check(f);assert.equal(ids.length,20);assert.throws(()=>check(ctrl));assert.throws(()=>check(f,new Set([ids[0]])));
	for(const change of [
		v=>{v.installs[0].trace.native["native/linux-x64/libleanshared.so"].sha256="0".repeat(64);}
		, v=>{v.installs[3].upload=v.installs[0].upload;}
		, v=>{v.installs[1].trace.calls.observations.relocated.strict.stdout="";}
	]){
		const bad=JSON.parse(f);change(bad);assert.throws(()=>check(JSON.stringify(bad)));
	}
});
test("four independent Composer controls bind the package, runtime, native bytes and both PHP strictness modes",async()=>{
	const parent=await raw("candidate-226b7fe8/owned-native-php"),bytes=await raw("package-repair-f3376a0/owned-composer-install-controls");
	assert.equal(sha256(bytes),"a28aa43d8eaed5cf34f51b3aa68ad26df839dbb825c17229788e37a5a2024774");
	const control=JSON.parse(bytes);checkOwnedComposerInstalls(parent,control,false);assert.throws(()=>checkOwnedComposerInstalls(parent,control,true));
	for(const change of [
		v=>{delete v.calls.observations.relocated.strict;}
		, v=>{v.sources.strict=v.sources.weak;}
		, v=>{delete v.calls.resolved["brick/math"];}
		, v=>{delete v.native["native/linux-x64/libleanshared.so"];}
		, v=>{v.component=v.api;}
		, v=>{v.calls.observations.installed.weak.stdout="";}
	]){
		const c=structuredClone(control);change(c.installs[0].trace);assert.throws(()=>checkOwnedComposerInstalls(parent,c,false));
	}
});

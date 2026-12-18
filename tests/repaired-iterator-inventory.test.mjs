/** @file Check which iterator positions installed clients actually exercise. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {iteratorControl,checkIteratorCompiles} from "../scripts/lib/repaired-iterator-compiles.mjs";
import {installedIteratorSdks,repairedIteratorCases} from "../scripts/lib/repaired-iterator-inventory.mjs";
const bytes=name=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
test("the six installed iterator cases require both products, both builds, both author routes and the exact stock lifecycle observations",async()=>{
	const r=JSON.parse(await bytes("iterator-sdks.json")),old=await iteratorControl();
	const check=(v,seen=new Set())=>repairedIteratorCases(canonicalJson(v.previousStock),v.producer,v.apps,seen);
	assert.deepEqual(await installedIteratorSdks(bytes,new Set()),r.positions);assert.equal(r.positions.length,6);await assert.rejects(check(r,new Set([r.positions[0]])));
	await assert.rejects(check({...r,producer: old}));await assert.rejects(check({...r,apps: r.previousStock}));
	for(const edit of [
		v=>v.producer.hosted.artifact++
		, v=>v.apps.records.pop()
		, v=>v.apps.records.reverse()
		, v=>v.producer.positions.pop()
		, v=>v.producer.installations[1].archive.bytes--
		, v=>v.producer.native.cpp.first.reviewed.installed.config.finalizer="open"
		, v=>v.apps.records[5].observation.occupied.outcomes.trap.exit=1
		, v=>delete v.apps.records[4].observation.relocated.selected["lib/libwasmtime.so"]
		, v=>delete v.apps.records[0].observation.occupied.pkg
		, v=>v.apps.producer=sha256(canonicalJson(old))
	]){const v=structuredClone(r);edit(v);await assert.rejects(check(v),undefined,String(edit));}
});
test("compiler capture rejects duplicate roots, cached invocations and drift from the author configuration",async()=>{
	const {producer: p}=JSON.parse(await bytes("iterator-sdks.json")),old=await iteratorControl();
	for(const edit of [
		a=>a.cpp.captures.second.reviewed.author=a.c.captures.first.ordinary.author
		, a=>a.c.captures.second.ordinary.cli=a.c.captures.first.ordinary.cli
		, a=>a["wit-wasi"].captures.second.reviewed.cache.policy="use"
		, a=>{for(const r of Object.values(a.cpp.captures))r.reviewed.config="0".repeat(64);}
		, a=>delete a.c.captures.second.ordinary
		, a=>a.cpp.captures.first.reviewed.package.sha256="1".repeat(64)
	]){const a=structuredClone(p.authors);edit(a);assert.throws(()=>checkIteratorCompiles(a,p.installations,old),undefined,String(edit));}
});

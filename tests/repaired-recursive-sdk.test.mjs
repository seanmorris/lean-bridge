/** @file A reused build tree or swapped C and C++ release must never qualify a recursive SDK. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {recursiveBuildRoots,recursiveSdkControl,repairedRecursiveInstalls} from "../scripts/lib/repaired-recursive-sdk.mjs";
import {recursiveRoutes} from "../scripts/lib/successor-recursive-sdk.mjs";
test("all four recursive SDKs pass independently installed CMake and pkg-config calls after relocation",async ()=>{
	const r=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-recursive-sdk.json",import.meta.url)));
	assert.equal((await repairedRecursiveInstalls(r)).length,24);
	for(const edit of [v=>{v.hosted.upload++;},v=>{delete v.installs["reviewed-ir/c"];},v=>{v.installs["ordinary-source/cpp"].relocated.pkg.providers["libleanshared.so"]="installed sdk/lib/libleanshared.so";}])
	{
		const bad=structuredClone(r);edit(bad);await assert.rejects(repairedRecursiveInstalls(bad));
	}
});
test("recursive SDK build captures follow both public package receipts and four independent authors",async ()=>{
	const {rows}=await recursiveSdkControl();
	const captures=["first","second"].flatMap(pass=>recursiveRoutes.map(route=>{
		const both=rows.filter(row=>row.path===route),{tree,binding,runtime,receipt}=both[0];
		return {pass,route,tree,binding,runtime,receipt,cache: {policy: "off",directory: null},targets: ["c","cpp"],archives: both.map(r=>r.archive.sha256),author: sha256(pass+route+"author"),output: sha256(pass+route+"output")};
	}));
	const check=c=>recursiveBuildRoots(c,rows);assert.match(check(captures),/^[0-9a-f]{64}$/u);
	for(const change of [
		c=>{c[0].output=c[2].author;}
		, c=>{c[1].receipt=c[0].receipt;}
		, c=>{c[3].cache.policy="use";}
		, c=>{c[1].archives.reverse();}
		, c=>{c[2].targets.pop();}
		, c=>{c.pop();}
	]){
		const c=structuredClone(captures);change(c);assert.throws(()=>check(c));
	}
});

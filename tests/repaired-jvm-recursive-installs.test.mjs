/** @file Verify installed recursive-value clients on the JVM. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {checkRecursiveJvmInstalls,installedRecursiveJvmInventory,recursiveJvmInstallerControl,repairedRecursiveJvmPositions} from "../scripts/lib/repaired-jvm-recursive-inventory.mjs";
test("recursive JVM controls cover distinct clients, relocated packages and source-located invalid calls",async()=>{
	const {routes,ids}=await recursiveJvmInstallerControl();assert.equal(new Set(ids).size,24);
	for(const change of [
		r=>{delete r[0].installs.java;},r=>{r[0].installs.kotlin.stages.pop();}
		, r=>{r[1].installs.java.resolution.direct.push("org.jetbrains.kotlin:kotlin-stdlib");}
		, r=>{r[0].installs.kotlin.refusals.pop();}
		, r=>{r[1].installs.java.stages[1].apiLocation=r[1].installs.java.stages[0].apiLocation;}
		, r=>{r[0].installs.kotlin.stages[1].recursive.recursiveChecks--;}
		, r=>{r[1].aliases.java.program=r[1].callers.kotlin.program;}]){const copy=structuredClone(routes);change(copy);assert.throws(()=>checkRecursiveJvmInstalls(copy));}
});
test("repaired Maven installs contribute 16 recursive and eight callback-alias positions once",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/jvm-recursive-installs.json",import.meta.url)),r=JSON.parse(raw);
	const ids=await installedRecursiveJvmInventory(raw,new Set());
	assert.equal(ids.filter(id=>id.includes("/recursive/")).length,16);assert.equal(ids.filter(id=>id.includes("/alias/")).length,8);
	await assert.rejects(installedRecursiveJvmInventory(raw,new Set(ids)));
	for(const mutate of [
		v=>{v.run++;},v=>{v.routes[0].upload++;},v=>{v.routes[0].captures.pop();}
		, v=>{v.routes[1].captures[0].author=v.routes[0].captures[0].author;}
		, v=>{v.routes[1].installs.kotlin.refusals.splice(1,1);}
		, v=>{v.routes[0].installs.java.stages[1].libs={};}]){
		const copy=structuredClone(r);mutate(copy);await assert.rejects(repairedRecursiveJvmPositions(copy,new Set()));
		}
});

import assert from "node:assert/strict";
import test from "node:test";
import {checkRecursiveJvmInstalls,recursiveJvmInstallerControl} from "../scripts/lib/repaired-jvm-recursive-inventory.mjs";
test("recursive JVM controls cover distinct clients, relocated packages and source-located invalid calls",async()=>{
	const {routes,ids}=await recursiveJvmInstallerControl();assert.equal(new Set(ids).size,24);
	for(const change of [r=>{delete r[0].installs.java;},r=>{r[0].installs.kotlin.stages.pop();},
		r=>{r[1].installs.java.resolution.direct.push("org.jetbrains.kotlin:kotlin-stdlib");},r=>{r[0].installs.kotlin.refusals.pop();},
		r=>{r[1].installs.java.stages[1].apiLocation=r[1].installs.java.stages[0].apiLocation;},
		r=>{r[0].installs.kotlin.stages[1].recursive.recursiveChecks--;},r=>{r[1].aliases.java.program=r[1].callers.kotlin.program;}])
	{const copy=structuredClone(routes);change(copy);assert.throws(()=>checkRecursiveJvmInstalls(copy));}
});

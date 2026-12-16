/** @file Verify unit callbacks through installed native bindings. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {installedNativeUnitPositions,nativeUnitParents,checkNativeUnitConsumer,checkNativeUnitTrials} from "../scripts/lib/repaired-native-unit-installs.mjs";
const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
test("four installed Unit callback arguments, not callback results or general callables",async()=>{
	const ids=await installedNativeUnitPositions(bytes,new Set());assert.equal(new Set(ids).size,4);assert.ok(ids.every(p=>p.endsWith("/callback-parameter")));
	await assert.rejects(installedNativeUnitPositions(bytes,new Set([ids[0]])),/already credited/u);
});
for(const h of ["c","cpp"])test(h+" requires both installed interfaces, including after the previous path is reoccupied",async()=>{
	const parents=await nativeUnitParents(h),r=JSON.parse(await bytes(h+"-unit-installs.json")),check=v=>checkNativeUnitConsumer(h,parents,v,new Set());
	assert.equal(check(r).length,2);
	assert.equal(checkNativeUnitTrials(h,parents,r.rows),undefined);
	const reversed=structuredClone(r.rows).reverse();
	assert.throws(()=>checkNativeUnitTrials(h,parents,reversed));
	const unfinished=structuredClone(r.rows);
	delete unfinished[1].trials.second.reoccupied;
	assert.throws(()=>checkNativeUnitTrials(h,parents,unfinished));
	assert.throws(()=>check({...r,scope: "historical-native-unit-installs"}));
	for(const edit of [
		v=>v.hosted.upload++
		, v=>v.product=parents.control.product
		, v=>v.rows.pop()
		, v=>v.compiler.sha256=v.parent
		, v=>delete v.rows[0].trials.second
		, v=>delete v.rows[0].trials.first.relocated.pkg
		, v=>v.rows[1].trials.second.reoccupied.config.providers["libleanshared.so"]="installed sdk/lib/libleanshared.so"
		, v=>v.rows[0].trials.second.installed.config.checks--]){
		const b=structuredClone(r);edit(b);assert.throws(()=>check(b));
		}
});

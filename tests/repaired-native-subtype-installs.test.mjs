/** @file Verify native Subtype consumers after relocation. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {checkNativeSubtypeDelivery,qualifyNativeCallbackSubtypes} from "../scripts/lib/repaired-native-subtype-installs.mjs";
import {nativeSubtypeControl} from "../scripts/lib/repaired-native-subtype-controls.mjs";
test("independent stock Subtype control follows the actual GCC/G++ binaries, shipped libraries and original callers",async()=>{
	const bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-callback-subtype-install-control.json",import.meta.url));
	assert.equal(sha256(bytes),"6fe729046487560a815d3b5f8830c58d48fa27a1cd0362055de1f151ba01be27");const r=JSON.parse(bytes),h=await nativeSubtypeControl();
	assert.equal(r.product,h.candidate);assert.equal((await checkNativeSubtypeDelivery(h,r)).length,8);
	for(const edit of [
		o=>o.compilers.cpp.sha256=o.compilers.c.sha256
		, o=>o.rows[0].upload=o.rows[2].upload
		, o=>delete o.rows[0].trial.reoccupied.pkg
		, o=>o.rows[2].trial.installed.config.selected["libgmp.so.10"]="0".repeat(64)
		, o=>o.rows[1].row.caller=o.rows[0].row.caller,o=>o.rows.pop()]){
		const bad=structuredClone(r);edit(bad);await assert.rejects(checkNativeSubtypeDelivery(h,bad));
		}
});
test("repaired callback Subtypes must reproduce both caller binaries on independent filesystems, as well as their behavior",async()=>{
	const read=async name=>JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-callback-subtype-"+name+".json",import.meta.url)));
	const [before,current,after]=await Promise.all(["fixed-control","producer","fixed-installs"].map(read));
	const check=(a,b,c,used=new Set())=>qualifyNativeCallbackSubtypes(a,b,c,used);
	const ids=await check(before,current,after);assert.equal(ids.length,8);
	await assert.rejects(check(before,current,after,new Set([ids[0]])),/already credited/u);
	await assert.rejects(check(before,current,before));await assert.rejects(check(before,{...current,hosted: {...current.hosted,job: current.hosted.job+1}},after));
	for(const edit of [
		r=>r.rows[1].trial.binaries.config="0".repeat(64)
		, r=>delete r.rows[0].trial.clientBuildDirectory

		, r=>r.rows[3].row.caller=r.rows[2].row.caller
		, r=>delete r.rows[0].trial.reoccupied.config]){
		const changed=structuredClone(after);edit(changed);await assert.rejects(check(before,current,changed));
		}
});

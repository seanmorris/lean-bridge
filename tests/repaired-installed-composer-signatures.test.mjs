/** @file Verify Composer signature calls from installed PHP applications. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {installedComposerSignatures,stockComposerSignaturePositions} from "../scripts/lib/repaired-composer-signature-inventory.mjs";
import {composerSignatureHistory} from "../scripts/lib/repaired-composer-signature-builds.mjs";
const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
test("the independent Composer restores add exactly ten distinct installed signatures",async()=>{
	const ids=await installedComposerSignatures(bytes,new Set());
	assert.equal(new Set(ids).size,10);assert.ok(ids.every(x=>x.startsWith("php-native/")&&x.endsWith("/signature")));
	await assert.rejects(installedComposerSignatures(bytes,new Set([ids[0]])),/already credited/u);
	await assert.rejects(installedComposerSignatures(async f=>f==="composer-dependent-installs.json"?bytes("composer-defaults-installs.json"):bytes(f),new Set()));
});
for(const [suite,want] of [["defaults",2],["dependent",2],["specializations",6]])test(suite+" requires both installed PHP modes, relocation and the original boundary callers",async()=>{
	const h=await composerSignatureHistory(),control=await bytes("composer-"+suite+"-install-control.json"),r=JSON.parse(await bytes("composer-"+suite+"-installs.json"));
	const check=x=>stockComposerSignaturePositions(suite,h,control,x,new Set());
	assert.equal(check(r).length,want);
	for(const alter of [
		x=>x.hosted.attempt++,x=>x.installs.reverse(),x=>x.installs[0].archive.bytes++
		, x=>x.installs[1].observations[1].sources.strict=x.installs[1].observations[1].sources.weak
		, x=>delete x.installs[0].observations[0].calls.observations.relocated.strict
		, x=>delete x.installs[0].observations[1].calls.resolved["brick/math"]
		, x=>x.builds.product=h.candidate]){
		const changed=structuredClone(r);alter(changed);assert.throws(()=>check(changed));
		}
});

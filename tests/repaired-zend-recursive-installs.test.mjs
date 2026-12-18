/** @file Test recursive values through installed native PHP bindings. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {checkRecursiveZendInstalls,recursiveZendInstallerControl,repairedRecursiveZendPositions,installedRecursiveZendInventory} from "../scripts/lib/repaired-zend-recursive-inventory.mjs";
test("recursive Zend installer control requires the transitive runtime and all relocated Node/Chromium calls",async()=>{
	const {old,installs,ids}=await recursiveZendInstallerControl();assert.equal(new Set(ids).size,12);
	for(const change of [
		x=>{delete x["reviewed-ir"];}
		, x=>{const a=x["ordinary-source"];a.npm.direct["php-wasm"]="0.1.0";}

		, x=>{x["ordinary-source"].stages.relocated.calls.pop();}
		, x=>{for(const s of Object.values(x["reviewed-ir"].stages))s.requests=[];}
		, x=>{delete x["ordinary-source"].composer.packages["brick/math"];}
		, x=>{delete x["reviewed-ir"].npm.packages["@lean-bridge/php-wasm-copied-runtime"];}]){const copy=structuredClone(installs);change(copy);assert.throws(()=>checkRecursiveZendInstalls(copy,old.rows));}
});
test("the repaired Zend receipt contributes twelve unique positions and cannot substitute the old component",async()=>{
	const bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-recursive-installs.json",import.meta.url)),r=JSON.parse(bytes);
	const ids=await installedRecursiveZendInventory(bytes,new Set());assert.equal(new Set(ids).size,12);
	await assert.rejects(installedRecursiveZendInventory(bytes,new Set(ids)));
	for(const change of [
		v=>{v.hosted.upload++;}
		, v=>{v.captures[0].builds.pop();}
		, v=>{v.rows[0].component=v.rows[1].component;}

		, v=>{v.installs["ordinary-source"].stages.relocated.result="";}
		, v=>{v.installs["reviewed-ir"].npm.direct["php-wasm"]="0.1.0";}]){
		const copy=structuredClone(r);change(copy);await assert.rejects(repairedRecursiveZendPositions(copy,new Set()));
		}
});

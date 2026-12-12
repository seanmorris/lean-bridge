/** @file Combined wasm32 builds still require six uniquely named successful uploads. */
import assert from "node:assert/strict";
import test from "node:test";
import {requireCompleteSuiteUploads} from "../scripts/lib/candidate-suite-replay.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {successorPhpWasmOrigin} from "../scripts/lib/successor-php-wasm-origin.mjs";

test("a passing sibling cannot stand in for an absent or failed PHP-Wasm archive",()=>{
	const lane=successorPhpWasmOrigin("php-wasm-collections",1,2);
	const artifacts=lane.expectedUploads.map(s=>({name: installedArtifactName(lane,s)}));
	const steps=lane.expectedUploads.map(s=>({name: "Retain "+s+" originals",conclusion: "success"}));
	const check=(items,stages,count=items.length)=>requireCompleteSuiteUploads(lane,{total_count: count,artifacts: items},{steps: stages});
	assert.equal(artifacts.length,6);check(artifacts,steps);
	assert.throws(()=>check(artifacts,steps,7));
	assert.throws(()=>check(artifacts.slice(1),steps));
	assert.throws(()=>check([...artifacts.slice(1),artifacts[1]],steps));
	assert.throws(()=>check(artifacts,steps.map((s,i)=>i===0?{...s,conclusion: "failure"}:s)));
	assert.throws(()=>successorPhpWasmOrigin("php-collections",1,2));
});

/** @file Check the join of the independently replayed npm package contracts and browser evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {npmSignatureInventory} from "../scripts/lib/successor-npm-signature-inventory.mjs";

test("a sibling archive, manually requested runtime or missing browser cannot count toward a package signature",async()=>{
	const path="docs/evidence/successor-c601940/npm-signatures-hosted.json";
	const raw=await readFile(new URL("../"+path,import.meta.url)).catch(error=>{if(error.code!=="ENOENT")throw error;return execFileSync("git",["show","HEAD:"+path],{maxBuffer: 8<<20});});
	const r=JSON.parse(raw),ids=npmSignatureInventory(r.suites);
	assert.deepEqual(ids,r.positions);assert.equal(ids.length,140);
	for(const change of [s=>{delete s.specializations;},s=>{s["direct-dependent"].hosted.upload=s["fin-callbacks"].hosted.upload;},s=>{s["host-null"].routes[0].named.profiles["node-javascript"].resolved.direct["@lean-bridge/runtime"]="1.0.0";},s=>{s["optional-parameter"].routes[1].named.profiles["browser-worker"].browser.requestedEngines.pop();},s=>{s.specializations.positions.pop();}])
	{
		const bad=structuredClone(r.suites);change(bad);assert.throws(()=>npmSignatureInventory(bad));
	}
});

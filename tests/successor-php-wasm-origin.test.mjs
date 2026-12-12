/** @file Combined wasm32 builds still require six uniquely named successful uploads. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {requireCompleteSuiteUploads} from "../scripts/lib/candidate-suite-replay.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {successorPhpWasmBuildEvents,successorPhpWasmOrigin} from "../scripts/lib/successor-php-wasm-origin.mjs";
import {zendPacketKeys} from "../scripts/lib/candidate-zend-packet-cells.mjs";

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

test("only the actual caller step supplies packet tool hashes and build markers",()=>{
	const begin="##[group]Run set -euo pipefail",end="##[endgroup]",upload="##[group]Run actions/upload-artifact@v7";
	const cmd='node ../verifier/scripts/run-candidate-c-family-corpus.mjs . "$GITHUB_WORKSPACE/php-wasm-corpus" php-wasm "${selection[@]}"';
	const log=[begin,"fake version",end,"old hash",begin,"\u001b[36;1m"+cmd+"\u001b[0m","echo fake",end,"real hash","first started",upload,"other hash"];
	assert.deepEqual(successorPhpWasmBuildEvents(log),["real hash","first started"]);
	assert.throws(()=>successorPhpWasmBuildEvents([...log,cmd]));
	assert.throws(()=>successorPhpWasmBuildEvents(log.filter((_,i)=>i!==7)));
	assert.throws(()=>successorPhpWasmBuildEvents(log.map(e=>e===upload?"##[group]Run something-else":e)));
	assert.throws(()=>successorPhpWasmBuildEvents(log.map(e=>e===begin?"##[group]Run installer":e)));
});

test("even a valid frozen packet pair cannot qualify the successor",async()=>{
	for(const id of ["aliases","variants"])
	{
		const receipt=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/zend-packet-"+id+".json",import.meta.url)));
		assert.ok(zendPacketKeys(receipt,id).length);
		const lane=successorPhpWasmOrigin("php-wasm-"+id,48931390576,150494256904);
		assert.throws(()=>zendPacketKeys(receipt,id,lane));
		assert.throws(()=>zendPacketKeys(receipt,id,{...lane,artifactProduct: receipt.candidate}));
	}
});

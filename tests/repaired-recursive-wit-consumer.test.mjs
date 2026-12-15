/** @file The actual original clients must work on both routes and load the moved SDK, even with a working decoy. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {checkRecursiveConsumers} from "../scripts/lib/repaired-recursive-wit-consumer.mjs";
import {checkRecursiveInstallerControl,checkRepairedRecursiveWit,installedRecursiveWitPositions} from "../scripts/lib/repaired-recursive-wit-inventory.mjs";
const read=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url));
const prior=await read("successor-c601940/wit-recursive-sdk-hosted.json"),raw=await read("package-repair-f3376a0/wit-recursive-install-control.json");
test("count exactly twelve recursive deployed positions on the repaired product, not unsupported fields",async()=>{
	const receipt=await read("package-repair-f3376a0/wit-recursive-sdk.json"),old=JSON.parse(prior),r=JSON.parse(receipt);
	const ids=await installedRecursiveWitPositions(prior,raw,receipt,new Set());assert.deepEqual(ids,r.positions);assert.equal(ids.length,12);assert.ok(!ids.some(k=>k.endsWith("/field")));
	await assert.rejects(installedRecursiveWitPositions(prior,raw,receipt,new Set([ids[0]])));
	for(const mutate of [v=>v.captures[0].builds.pop(),v=>{v.roots[1]=v.roots[0];},v=>{v.hosted.attempt++;},v=>{v.rows[0].stages.moved=v.rows[0].stages.installed;},v=>{v.product=old.product;}])
	{const copy=structuredClone(r);mutate(copy);await assert.rejects(checkRepairedRecursiveWit(copy,old,new Set()));}
});
test("the independent Wasmtime installer reproduces the authentic earlier job before testing the repair",async()=>{
	const old=await checkRecursiveInstallerControl(prior,raw);assert.equal(old.positions.length,12);
	await assert.rejects(checkRecursiveInstallerControl(raw,prior));
});
test("reject substitution, changed output, missing error cases and the old prefix even with matching library bytes",()=>{
	const {rows,installs}=JSON.parse(raw);
	for(const mutate of [
		s=>{s[1]=s[0];},s=>{s[0].decoy=s[0].archive;},s=>{s[0].faults.pop();}
		, s=>{delete s[1].probes["boundary.so"];}
		, s=>{s[0].probes.consumer.sourceSha256=s[0].probes.values.sourceSha256;}
		, s=>{s[1].stages.moved.observation.values.callbacks--;}
		, s=>{s[0].stages.reoccupied.providers.documentation["libstructured.so"].file="installed sdk/lib/libstructured.so";}
	]){const copy=structuredClone(installs);mutate(copy);assert.throws(()=>checkRecursiveConsumers(copy,rows));}
});

/** @file The actual original clients must work on both routes and load the moved SDK, even with a working decoy. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {checkRecursiveConsumers} from "../scripts/lib/repaired-recursive-wit-consumer.mjs";
import {checkRecursiveInstallerControl} from "../scripts/lib/repaired-recursive-wit-inventory.mjs";
const read=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url));
const prior=await read("successor-c601940/wit-recursive-sdk-hosted.json"),raw=await read("package-repair-f3376a0/wit-recursive-install-control.json");
test("the independent Wasmtime installer reproduces the authentic earlier job before testing the repair",async()=>{
	const old=await checkRecursiveInstallerControl(prior,raw);assert.equal(old.positions.length,12);
	await assert.rejects(checkRecursiveInstallerControl(raw,prior));
});
test("reject substitution, changed output, missing error cases and the old prefix even with matching library bytes",()=>{
	const {rows,installs}=JSON.parse(raw);
	for(const mutate of [
		s=>{s[1]=s[0];},s=>{s[0].decoy=s[0].archive;},s=>{s[0].faults.pop();},
		s=>{delete s[1].probes["boundary.so"];},s=>{s[0].probes.consumer.sourceSha256=s[0].probes.values.sourceSha256;},
		s=>{s[1].stages.moved.observation.values.callbacks--;},
		s=>{s[0].stages.reoccupied.providers.documentation["libstructured.so"].file="installed sdk/lib/libstructured.so";}
	]){const copy=structuredClone(installs);mutate(copy);assert.throws(()=>checkRecursiveConsumers(copy,rows));}
});

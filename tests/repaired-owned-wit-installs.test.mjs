/** @file Wasmtime ownership requires real loader, ownership and installed caller evidence, not historical credit. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkOwnedWitInstalls} from "../scripts/lib/repaired-owned-wit-installs.mjs";
const raw=n=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+n+".json",import.meta.url));
test("historical ownership SDKs run as installed and moved CMake and pkg-config dependencies",async()=>{
	const b=await raw("owned-wit-install-controls");assert.equal(sha256(b),"ba302ef898b7529fa633bc53362494d88abaf3a97629c7cff9396b18020855b1");
	const c=JSON.parse(b);assert.equal((await checkOwnedWitInstalls(c,false)).length,24);await assert.rejects(checkOwnedWitInstalls(c,true));
	for(const edit of [
		v=>{delete v.installs[0].trial.relocated.config;}
		, v=>{v.installs[3].trial.reoccupied.pkg.providers["libwasmtime.so"]="system";}
		, v=>{v.installs[2].archive=v.installs[0].archive;}
		, v=>{v.installs[1].trial.relocated.pkg.checks=928;}
	]){
		const bad=structuredClone(c);edit(bad);await assert.rejects(checkOwnedWitInstalls(bad,false));
	}
});

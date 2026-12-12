/** @file Identical filenames never stand in for the package ID, archive, owned runtime or relocated result. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkOwnedNugetInstalls} from "../scripts/lib/repaired-managed-owned-nuget-installs.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
test("all four earlier ownership packages restore by name and preserve the right runtime and moved application",async()=>{
	const parent=await raw("candidate-226b7fe8/owned-nuget"),control=await raw("package-repair-f3376a0/owned-nuget-install-controls");
	assert.equal(sha256(control),"51ae1b8de923f2103dc2ede71252e52a938c8b70e938289df04afca894852d52");
	const c=JSON.parse(control);checkOwnedNugetInstalls(parent,c,false);assert.throws(()=>checkOwnedNugetInstalls(parent,c,true));
	for(const edit of [
		v=>{v.installs[1].trace.resolved=v.installs[0].trace.resolved;}
		, v=>{v.installs[2].trace.relocated=v.installs[3].trace.relocated;}
		, v=>{v.installs[3].trace.native={};}
		, v=>{v.installs[2].trace.archive=v.installs[0].trace.archive;}
	]){
		const bad=structuredClone(c);edit(bad);assert.throws(()=>checkOwnedNugetInstalls(parent,bad,false));
	}
});

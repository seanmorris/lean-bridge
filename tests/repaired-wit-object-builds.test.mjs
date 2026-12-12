/** @file Repeated working directories and a sibling author cannot qualify a Wasmtime SDK. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkWitObjectRoots} from "../scripts/lib/repaired-wit-object-builds.mjs";
const previous=JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/wit-objects-hosted.json",import.meta.url)));
for(const suite of ["exchange","meters"])test(suite+" requires separate physical roots for both builds of each original author",()=>{
	const {rows}=previous.suites[suite].author,all=[0,1].map(i=>Object.fromEntries(Object.entries(rows).map(([route,r])=>[route,{route,tree: r.tree,receipt: r.receipt,archive: r.archive,cache: {policy: "off",directory: null},targets: ["wit-wasi"],author: sha256(i+route+"author"),output: sha256(i+route+"output")}])));const check=b=>checkWitObjectRoots(suite,b,[rows,rows]);
	assert.equal(check(all).length,4*Object.keys(rows).length);
	for(const edit of [
		v=>{v[0].ordinary.output=v[1].reviewed.author;}
		, v=>{v[1].ordinary.cache.policy="use";}
		, v=>{v[0].reviewed.tree=v[0].ordinary.tree;}
		, v=>{delete v[1].ordinary;}
	]){
		const bad=structuredClone(all);edit(bad);assert.throws(()=>check(bad));
	}
});

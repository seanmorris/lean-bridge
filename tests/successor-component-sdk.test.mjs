/** @file An indistinguishable decoy is not an acceptable provider, even when the caller prints the right answer. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkComponentDeployment,componentProduct} from "../scripts/lib/successor-component-oracle.mjs";

test("stock SDK evidence rejects the old provider despite identical library digests and outputs",()=>{
	const identity={verifier: "a".repeat(40),lib: "shop",route: "ordinary-source"},hash=sha256("same bytes");
	const libs=Object.fromEntries(["component","lean_bridge_native","leanshared","shop","shop_wasmtime","wasmtime"].map(s=>["lib/lib"+s+".so",hash]));
	const expected={results: [1],errors: [2]};
	const files=Object.fromEntries(Object.keys(libs).map(p=>[p,{sha256: hash}]));
	const copy={receipt: hash,archives: [{},{archive: {sha256: hash}}]};
	const q={source: "public caller",expected,oracle: hash,refusals: 1,copy,witManifest: {files}};
	const stages=["installed","relocated","reoccupied"].map(stage=>({
		stage
		, selected: libs
		, observation: sha256(canonicalJson(expected))
		, results: 1
		, errors: 1
		, providers: Object.fromEntries(Object.keys(libs).map(p=>[p,(stage==="installed"?"original/":"moved application/")+p]))
	}));
	const d={product: componentProduct,...identity,receipt: hash,archive: hash,caller: sha256(q.source),binary: hash,oracle: hash,refusals: 1,stages};
	checkComponentDeployment(q,d,identity);const foreign=structuredClone(d);
	foreign.stages[2].providers["lib/libshop.so"]="original/lib/libshop.so";
	assert.throws(()=>checkComponentDeployment(q,foreign,identity),/foreign SDK during reoccupied/u);
	const partial=structuredClone(d);delete partial.stages[1].selected["lib/libleanshared.so"];
	assert.throws(()=>checkComponentDeployment(q,partial,identity));
});

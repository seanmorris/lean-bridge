/** @file A Cargo worker result must come from the actual installed CLI, matched routes and disjoint authors. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkRustWorkerBuilds,repairedRustCli} from "../scripts/lib/repaired-rust-worker-builds.mjs";
const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/rust-workers.json",import.meta.url))),releases=old.semantic.releases;
test("Rust producer observations bind every public CLI invocation without crediting a control",()=>{
	const events=["first","second"].map(pass=>({pass,builds:["ordinary","reviewed","peer"].map(route=>{
		const r=releases[route];return {route,...repairedRustCli,tree:r.source,receipt:r.receipt,binding:r.binding,
			packs:{component:r.component.sha256,runtime:r.runtime.sha256},author:sha256(pass+route+"author"),output:sha256(pass+route+"output"),cache:{policy:"off",directory:null},targets:["cargo"]};
	})}));
	checkRustWorkerBuilds(events,releases);
	for(const mutate of [v=>v.pop(),v=>{v[1].builds[1].author=v[0].builds[2].output;},v=>{v[0].builds[1].tree=releases.ordinary.source;},
		v=>{v[1].builds[2].packs.component=releases.ordinary.component.sha256;},v=>{v[0].builds[0].cli=sha256("other CLI");},
		v=>{v[1].builds[0].cache.policy="use";},v=>{v[1].builds[2].targets=["npm"];}])
	{const copy=structuredClone(events);mutate(copy);assert.throws(()=>checkRustWorkerBuilds(copy,releases));}
});

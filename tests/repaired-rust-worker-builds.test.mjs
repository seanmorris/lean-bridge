/** @file A Cargo worker result must come from the actual installed CLI, matched routes and disjoint authors. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRustWorkerBuilds,repairedRustCli} from "../scripts/lib/repaired-rust-worker-builds.mjs";
import {repairedRustWorkerProducer,repairedRustWorkerSpec} from "../scripts/lib/repaired-rust-worker-origin.mjs";
import {repairedRustWorkerPositions} from "../scripts/lib/repaired-rust-worker-installs.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/rust-workers.json",import.meta.url))),releases=old.semantic.releases;
const events=["first","second"].map(pass=>({pass,builds:["ordinary","reviewed","peer"].map(route=>{
		const r=releases[route];return {route,...repairedRustCli,tree:r.source,receipt:r.receipt,binding:r.binding,
			packs:{component:r.component.sha256,runtime:r.runtime.sha256},author:sha256(pass+route+"author"),output:sha256(pass+route+"output"),cache:{policy:"off",directory:null},targets:["cargo"]};
	})}));
test("Rust producer observations bind every public CLI invocation without crediting a control",()=>{
	checkRustWorkerBuilds(events,releases);
	for(const mutate of [v=>v.pop(),v=>{v[1].builds[1].author=v[0].builds[2].output;},v=>{v[0].builds[1].tree=releases.ordinary.source;},
		v=>{v[1].builds[2].packs.component=releases.ordinary.component.sha256;},v=>{v[0].builds[0].cli=sha256("other CLI");},
		v=>{v[1].builds[0].cache.policy="use";},v=>{v[1].builds[2].targets=["npm"];}])
	{const copy=structuredClone(events);mutate(copy);assert.throws(()=>checkRustWorkerBuilds(copy,releases));}
});
test("the retained Cargo evidence cannot skip a build, substitute the peer or omit a local client",async()=>{
	const check=repairedRustWorkerPositions,hash=v=>sha256(canonicalJson(v));
	await assert.rejects(check(old));
	// Exercise the evidence validator, not the release: synthetic captures never enter the ledger.
	const r=structuredClone(old);Object.assign(r,{scope:"reinstalled-repaired-rust-workers",candidate:workshopPackageProduct,verifier:repairedRustWorkerProducer,captures:events});
	r.inputs["tests/helpers/native-effect-consumers.mjs"]="3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285";
	r.extraConsumers=Object.fromEntries(["ordinary","reviewed"].map(route=>[route,{binary:r.passes[1].binaries[route],evidence:r.semantic.observations[route]}]));
	r.comparison=hash({schemaVersion:1,scope:"repaired-installed-rust-worker-crates",candidate:r.candidate,verifier:r.verifier,inputs:r.inputs,tools:r.tools,client:r.client,builds:r.passes.map(v=>v.semantic),crates:r.crates,captures:events});
	assert.equal((await check(r)).length,18);
	for(const mutate of [v=>{delete v.extraConsumers.reviewed;},v=>{v.extraConsumers.ordinary=v.extraConsumers.reviewed;},v=>{v.passes[0].terminal="1..0";},
		v=>{v.captures[0].builds[0].receipt=releases.peer.receipt;},v=>{v.semantic.releases.peer.source=releases.ordinary.source;},
		v=>{v.scope=old.scope;},v=>{v.comparison=old.comparison;}])
	{const copy=structuredClone(r);mutate(copy);await assert.rejects(check(copy));}
	const {group,start,finish,checkOrder}=repairedRustWorkerSpec;
	const log=events.flatMap(({pass,builds})=>[group+"/"+pass+": "+start,"Rust worker CLI builds "+pass+" "+hash(builds),group+"/"+pass+" verified "+r.passes[0].semantic]);
	log.push(finish+r.comparison);assert.deepEqual(checkOrder(log).captures,Object.fromEntries(events.map(e=>[e.pass,hash(e.builds)])));
	assert.throws(()=>checkOrder(log.filter((_,i)=>i!==1)));assert.throws(()=>checkOrder(log.toSpliced(2,0,log[1])));
});

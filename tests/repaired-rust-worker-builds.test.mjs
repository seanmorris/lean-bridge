/** @file A Cargo worker result must come from the actual installed CLI, matched routes and disjoint authors. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRustWorkerBuilds,repairedRustCli} from "../scripts/lib/repaired-rust-worker-builds.mjs";
import {repairedRustWorkerProducer,repairedRustWorkerSpec} from "../scripts/lib/repaired-rust-worker-origin.mjs";
import {installedRustWorkerInventory,repairedRustWorkerPositions} from "../scripts/lib/repaired-rust-worker-installs.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/rust-workers.json",import.meta.url))),releases=old.semantic.releases;
const events=["first","second"].map(pass=>({pass
	, builds: ["ordinary","reviewed","peer"].map(route=>{
		const r=releases[route];return {
			route,...repairedRustCli,tree: r.source,receipt: r.receipt,binding: r.binding
			, packs: {component: r.component.sha256,runtime: r.runtime.sha256}
			, author: sha256(pass+route+"author")
			, output: sha256(pass+route+"output")
			, cache: {policy: "off",directory: null}
			, targets: ["cargo"]};
	})
}));
test("Rust producer observations bind every public CLI invocation without crediting a control",()=>{
	checkRustWorkerBuilds(events,releases);
	for(const mutate of [
		v=>v.pop()
		, v=>{v[1].builds[1].author=v[0].builds[2].output;}
		, v=>{v[0].builds[1].tree=releases.ordinary.source;}
		, v=>{v[1].builds[2].packs.component=releases.ordinary.component.sha256;}
		, v=>{v[0].builds[0].cli=sha256("other CLI");}
		, v=>{v[1].builds[0].cache.policy="use";}
		, v=>{v[1].builds[2].targets=["npm"];}]){const copy=structuredClone(events);mutate(copy);assert.throws(()=>checkRustWorkerBuilds(copy,releases));}
});
test("the retained Cargo evidence cannot skip a build, substitute the peer or omit a local client",async()=>{
	const check=repairedRustWorkerPositions,hash=v=>sha256(canonicalJson(v));
	await assert.rejects(check(old));
	// Exercise the evidence validator, not the release: synthetic captures never enter the ledger.
	const r=structuredClone(old);Object.assign(r,{scope: "reinstalled-repaired-rust-workers",candidate: workshopPackageProduct,verifier: repairedRustWorkerProducer,captures: events});
	r.inputs["tests/helpers/native-effect-consumers.mjs"]="3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285";
	r.extraConsumers=Object.fromEntries(["ordinary","reviewed"].map(route=>[route,{binary: r.passes[1].binaries[route],evidence: r.semantic.observations[route]}]));
	r.comparison=hash({schemaVersion: 1,scope: "repaired-installed-rust-worker-crates",candidate: r.candidate,verifier: r.verifier,inputs: r.inputs,tools: r.tools,client: r.client,builds: r.passes.map(v=>v.semantic),crates: r.crates,captures: events});
	assert.equal((await check(r)).length,18);
	for(const mutate of [
		v=>{delete v.extraConsumers.reviewed;}
		, v=>{v.extraConsumers.ordinary=v.extraConsumers.reviewed;}
		, v=>{v.passes[0].terminal="1..0";}
		, v=>{v.captures[0].builds[0].receipt=releases.peer.receipt;}
		, v=>{v.semantic.releases.peer.source=releases.ordinary.source;}
		, v=>{v.scope=old.scope;}
		, v=>{v.comparison=old.comparison;}]){const copy=structuredClone(r);mutate(copy);await assert.rejects(check(copy));}
	const {group,start,finish,checkOrder}=repairedRustWorkerSpec;
	const log=events.flatMap(({pass,builds})=>[group+"/"+pass+": "+start,"Rust worker CLI builds "+pass+" "+hash(builds),group+"/"+pass+" verified "+r.passes[0].semantic]);
	log.push(finish+r.comparison);assert.deepEqual(checkOrder(log).captures,Object.fromEntries(events.map(e=>[e.pass,hash(e.builds)])));
	assert.throws(()=>checkOrder(log.filter((_,i)=>i!==1)));assert.throws(()=>checkOrder(log.toSpliced(2,0,log[1])));
});
test("the two independently compiled historical Cargo controls match the original installed programs but never qualify the repair",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/rust-worker-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"92bc8a79c203ee61ee481ddf3de5370a3ec574a2c15c06e8c96436dd9da1342a");
	const {extraConsumers,...original}=JSON.parse(raw);assert.deepEqual(original,old);
	assert.deepEqual(Object.keys(extraConsumers).sort(),["ordinary","reviewed"]);
	for(const route of Object.keys(extraConsumers))
	{
		assert.match(extraConsumers[route].binary,/^[a-f0-9]{64}$/u);
		assert.deepEqual(extraConsumers[route].evidence,old.semantic.observations[route]);
	}
	await assert.rejects(repairedRustWorkerPositions({...original,extraConsumers}));
});
test("only the original repaired Cargo upload and independent consumers can enter the release ledger",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/rust-workers.json",import.meta.url)),r=JSON.parse(raw);
	const ids=await installedRustWorkerInventory(raw,new Set());assert.equal(ids.length,18);
	await assert.rejects(installedRustWorkerInventory(raw,new Set([ids[0]])));
	const wrong=structuredClone(r);wrong.hosted.artifact=old.hosted.artifact;await assert.rejects(installedRustWorkerInventory(canonicalJson(wrong),new Set()));
	for(const change of [
		v=>{v.extraConsumers.reviewed.evidence.provider="wrong";}
		, v=>{delete v.extraConsumers.ordinary.evidence.relocated;}

		, v=>{v.captures[1].builds[2].receipt=v.captures[1].builds[0].receipt;}
		, v=>{v.passes[0].terminal=v.passes[1].terminal;}]){const v=structuredClone(r);change(v);await assert.rejects(repairedRustWorkerPositions(v));}
});

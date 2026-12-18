/** @file Exercise the actual named npm installations, including Gauge's independent Inspector peer. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareGapExecutions,compareNamedGap,syncGapParents} from "../scripts/lib/repaired-npm-gap-deliveries.mjs";
import {qualifiedSyncGapCases,repairedSyncGapInventory} from "../scripts/lib/repaired-npm-gap-inventory.mjs";
import {repairedSyncGapProducer,repairedSyncGapJob} from "../scripts/lib/candidate-npm-gap-origin.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url)),raw=read("package-repair-f3376a0/npm-sync-gap-install-controls.json");
test("the 20 new signatures and fields require both original uploads and independent five-host executions",()=>{
	const previous=Object.fromEntries(["Pulls","Gauge"].map(k=>[k,read("candidate-226b7fe8/npm-"+k.toLowerCase()+".json")]));
	const r=JSON.parse(read("package-repair-f3376a0/npm-sync-gaps.json")),check=x=>qualifiedSyncGapCases(previous,x);
	assert.equal(check(r).length,20);
	for(const change of [
		x=>{x.suites.Pulls.provenance.digest=x.suites.Gauge.provenance.digest;}
		, x=>{delete x.suites.Gauge.independent.groups.browser[0].engines.webkit;}
		, x=>{x.positions.pop();}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
	}
});
test("name-only installs resolve the runtime transitively and reproduce Node, typed, page, React and worker observations",()=>{
	const b=JSON.parse(raw);assert.equal(sha256(raw),"3b827739f4e3c48eea6d158a293e5c8ecc2261ed36d11c82a6e86403e7d37e99");
	assert.equal(b.scope,"historical-named-sync-gap-controls");assert.deepEqual(Object.keys(b.suites).sort(),Object.keys(syncGapParents).sort());
	for(const [module,suite] of Object.entries(b.suites))
	{
		const previous=read("candidate-226b7fe8/npm-"+module.toLowerCase()+".json"),{original}=JSON.parse(previous).local;assert.equal(sha256(previous),suite.parent);
		for(const browser of [false,true])
		{
			const rows=suite[browser?"browser":"node"],check=rows=>compareNamedGap(module,{original,rows},previous,true,browser);check(rows);
			const changes=[
				r=>{r[0].resolved.direct["@lean-bridge/runtime"]=r[0].resolved.packages["@lean-bridge/runtime"].version;}
				, r=>{r[1].resolved.packages["@lean-bridge/runtime"].archive="0".repeat(64);}
				, r=>{r[1].after.js=r[1].after.typed;}
			];
			if(module==="Gauge")changes.push(r=>{delete r[0].resolved.direct["@example/record-peer"];});
			if(browser)changes.push(r=>{delete r[1].engines.webkit;});
			for(const change of changes)
{const bad=structuredClone(rows);change(bad);assert.throws(()=>check(bad));}
		}
	}
});
test("an independent named execution must still match each real realm and every resolved package after a local browser upgrade",()=>{
	const {Gauge: {node,browser}}=JSON.parse(raw).suites,original={groups: {node,browser}},local=structuredClone(original);
	local.groups.browser[0].engines.webkit.version="99.2";compareGapExecutions(original,local);
	for(const mutate of [
		r=>{r.browser[0].engines.webkit.observations.worker=null;}
		, r=>{delete r.browser[1].engines.firefox;}
		, r=>{r.node[0].resolved.packages["@example/record-peer"].archive="0".repeat(64);}
		, r=>{r.node.reverse();}
	]){
		const bad=structuredClone(local);mutate(bad.groups);assert.throws(()=>compareGapExecutions(original,bad));
	}
});
test("aggregate validation rejects partial runs, swapped package identities and errors shared by both replays",()=>{
	// Model the receipt shape with actual historical caller outputs; never write this control to release evidence.
	const previous={},suites={},historical=JSON.parse(raw).suites,product=workshopPackageProduct,verifier=repairedSyncGapProducer;
	for(const [i,module] of Object.keys(syncGapParents).entries())
	{
		previous[module]=read("candidate-226b7fe8/npm-"+module.toLowerCase()+".json");
		const {builds: rows}=JSON.parse(previous[module]).local.original,{node,browser}=historical[module];
		const builds={schemaVersion: 1,scope: "twice-built-npm-"+module,candidate: product,verifier,rows};
		const hosted={scope: "repaired-named-sync-clients",module,product,verifier,builds: sha256(canonicalJson(builds)),groups: {node,browser}};
		const provenance={...repairedSyncGapJob,attempt: 1,upload: i+1,bytes: 100,digest: "sha256:"+sha256(module),log: sha256("control")};
		suites[module]={scope: "replayed-repaired-named-sync-gap",module,product,verifier,provenance,builds,hosted,independent: structuredClone(hosted)};
	}
	const verify=x=>repairedSyncGapInventory(previous,x),ids=verify(suites);assert.equal(ids.length,20);
	assert.equal(ids.filter(k=>k.includes("/host-object/")&&k.endsWith("/field")).length,10);
	assert.equal(ids.filter(k=>k.includes("/iterator/")&&k.endsWith("/signature")).length,10);
	for(const change of [
		s=>{delete s.Gauge;}
		, s=>{s.Pulls.provenance.upload=s.Gauge.provenance.upload;}
		, s=>{s.Pulls.provenance.attempt++;}
		, s=>{s.Pulls.provenance.log=sha256("another job");}
		, s=>{s.Pulls.builds.rows.reverse();}
		, s=>{s.Gauge.independent.groups.browser[1].engines.chromium.observations.worker=null;}
		, s=>{for(const r of [s.Gauge.hosted,s.Gauge.independent])r.groups.node[1].receipt=r.groups.node[0].receipt;}
		, s=>{for(const r of [s.Gauge.hosted,s.Gauge.independent])r.groups.browser[1].wasm=[s.Gauge.builds.rows[2].side];}
		, s=>{for(const r of [s.Pulls.hosted,s.Pulls.independent])r.builds=sha256("unrelated archive");}
	]){
		const bad=structuredClone(suites);change(bad);assert.throws(()=>verify(bad));
	}
});

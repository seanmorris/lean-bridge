/** @file Check source selection and actual hosted exchange calls without admitting historical coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkExchangeInputs,exchangeTarget} from "../scripts/lib/repaired-npm-exchange-inputs.mjs";
import {compareExchangeInstall,exchangeParents} from "../scripts/lib/repaired-npm-exchange-controls.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {corpusCandidate,successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {compareRepairedExchanges} from "../scripts/lib/repaired-npm-exchange-deliveries.mjs";
import {repairedNpmExchangePositions} from "../scripts/lib/repaired-npm-exchange-inventory.mjs";
import {repairedExchangeProducer,npmExchangeLane} from "../scripts/lib/successor-npm-exchange-origin.mjs";
const receipt=s=>{
	const raw=readFileSync(new URL("../docs/evidence/successor-c601940/npm-"+s+"-exchange-hosted.json",import.meta.url));assert.equal(sha256(raw),exchangeParents[s]);return JSON.parse(raw);
};
test("only the three original repaired exchange uploads qualify their 120 distinct cases",()=>{
	const parents=Object.fromEntries(Object.keys(exchangeParents).map(s=>[s,canonicalJson(receipt(s))]));
	const b=JSON.parse(readFileSync(new URL("../docs/evidence/package-repair-f3376a0/npm-exchanges.json",import.meta.url)));
	const check=(v,seen=new Set())=>repairedNpmExchangePositions(parents,v,seen);
	assert.equal(check(b).length,120);assert.throws(()=>check(b,new Set([b.positions[0]])));
	for(const mutate of [
		v=>{v.suites.ticket.hosted.run++;}
		, v=>{v.suites.tariff.hosted.digest=v.suites.ticket.hosted.digest;}
		, v=>{v.suites.ticket.log=v.suites.ticket.rows[0].component;}
		, v=>{v.suites.ticket.rows[0].component=v.suites.ticket.rows[1].component;}
		, v=>{delete v.suites["application-callbacks"];}
		, v=>{v.positions[0]=v.positions[1];}
	]){
		const bad=structuredClone(b);mutate(bad);assert.throws(()=>check(bad));
	}
});
test("all three named exchange suites pin both Lean authors and every real consumer source",()=>{
	for(const [flag,p] of [["--repair",workshopPackageProduct],["--successor",successorNpmProduct],["",corpusCandidate]])
		assert.deepEqual(exchangeTarget([flag,"product"].filter(Boolean)),{args: ["product"],candidate: p,repair: flag==="--repair"});
	assert.throws(()=>exchangeTarget(["--unknown","product"]));
	for(const s of Object.keys(exchangeParents))
	{
		const r=receipt(s),f={trees: r.rows.map(row=>row.sourceTree),sources: r.sources,inputs: r.inputs??null};checkExchangeInputs(s,f);
		assert.throws(()=>checkExchangeInputs(s,{...f,trees: f.trees.toReversed()}));assert.throws(()=>checkExchangeInputs(s,{...f,sources: {}}));
	}
});
test("local browser versions may differ; hosted values, npm graphs, realms and moved executions may not",()=>{
	for(const s of Object.keys(exchangeParents))
	{
		const r=receipt(s);
		for(const clients of Object.values(r.named.rows))for(const hosted of Object.values(clients))
		{
			const local=structuredClone(hosted);
			for(const row of Object.values(local.browsers))for(const phase of [row.first,row.relocated])phase.chromium.version="1.2.3";
			const result=compareExchangeInstall(hosted,local);assert.equal(result.versions.chromium,"1.2.3");assert.notEqual(result.local,result.hosted);
			for(const mutate of [
				b=>{delete b.browsers.react.first.webkit.observations.react;}
				, b=>{delete b.browsers.plain.relocated.firefox.observations.worker;}
				, b=>{b.browsers.react.resolved=b.browsers.plain.resolved;}
				, b=>{b.node.relocated=false;}
				, b=>{b.receipt=r.log;}
			]){
				const bad=structuredClone(local);mutate(bad);assert.throws(()=>compareExchangeInstall(hosted,bad));
			}
		}
	}
});
test("repaired accounting demands distinct uploads, both routes, and independently matched installs",()=>{
	for(const suite of Object.keys(exchangeParents))
	{
		const old=receipt(suite),parent=canonicalJson(old),r=structuredClone(old),lane=npmExchangeLane(suite,3,4,true);
		assert.equal(lane.requireSuccess,true);assert.deepEqual([lane.verifier,lane.artifactProduct],[repairedExchangeProducer,workshopPackageProduct]);
		assert.throws(()=>compareRepairedExchanges(parent,old));
		// Construct only an accounting fixture. The live replay separately authenticates these IDs and bytes.
		r.scope="repaired-installed-by-name-npm-"+suite;r.candidate=workshopPackageProduct;r.verifier=lane.verifier;
		Object.assign(r.hosted,{run: 3,job: 4,upload: 5});Object.assign(r.named,{scope: "repaired-by-name-npm-exchange",product: r.candidate,verifier: r.verifier});
		r.local={};for(const [route,clients] of Object.entries(r.named.rows))r.local[route]=Object.fromEntries(Object.entries(clients).map(([n,v])=>[n,compareExchangeInstall(v,v)]));
		assert.equal(compareRepairedExchanges(parent,r).length,2);
		const name=Object.keys(r.local.reviewed)[0];
		for(const mutate of [
			v=>{v.hosted.job=old.hosted.job;}
			, v=>{v.positions.pop();}
			, v=>{delete v.local.ordinary;}
			, v=>{v.local.reviewed[name].local=r.log;}
			, v=>{v.local.reviewed[name].versions.webkit="99.42";}
			, v=>{v.named.verifier=old.verifier;}
		]){
			const bad=structuredClone(r);mutate(bad);assert.throws(()=>compareRepairedExchanges(parent,bad));
		}
	}
});

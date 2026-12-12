/** @file Check source selection and actual hosted exchange calls without admitting historical coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkExchangeInputs,exchangeTarget} from "../scripts/lib/repaired-npm-exchange-inputs.mjs";
import {compareExchangeInstall,exchangeParents} from "../scripts/lib/repaired-npm-exchange-controls.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {corpusCandidate,successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
const receipt=s=>{
	const raw=readFileSync(new URL("../docs/evidence/successor-c601940/npm-"+s+"-exchange-hosted.json",import.meta.url));assert.equal(sha256(raw),exchangeParents[s]);return JSON.parse(raw);
};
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

/** @file Exercise negative archive joins without manufacturing release evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmWorkerRoutes,workerPositions,workerTitle} from "../../scripts/lib/candidate-jvm-worker-evidence.mjs";
import {checkWorkerTrial,workerComparison,workerSeed} from "../../scripts/lib/candidate-jvm-worker-replay.mjs";
const hash=v=>sha256(canonicalJson(v));
const receipts=Object.fromEntries(jvmWorkerRoutes.map(r=>[r,Buffer.from(r)])),sources={java: "sample",kotlin: "sample"};
const packs=Object.fromEntries(jvmWorkerRoutes.map(r=>[r,{ir: "contract",receipt: sha256(receipts[r]),artifacts: [r+".jar",r+".pom"]}]));
const outputs=["Java: installed class workers, backpressure, exceptions and shutdown","Kotlin: installed suspend, Flow and cancellation across bindings"]
	.flatMap(t=>["ordinary-first","peer-first"].map(order=>order+": "+t)).concat("Modified worker ledger refused","Modified worker jni refused");
const observations=Object.fromEntries(["ordinary","reviewed"].map(r=>[r,{
	route: r
	, publicIr: packs[r].ir
	, positions: workerPositions
	, sources
	, consumers: outputs
	, packages: [r,"peer"].map(route=>({name: route==="peer"?"workshop-peer":"workshop",receipt: packs[route].receipt,artifacts: packs[route].artifacts}))}]));
const tap=Buffer.from([
	"TAP version 13","# Subtest: "+workerTitle,"ok 1 - "+workerTitle
	, ...Object.values(observations).map(({packages,consumers})=>"# "+JSON.stringify({packages,consumers}))
	, "1..1"
	, "# tests 1"
	, "# suites 0"
	, "# pass 1"
	, "# fail 0"
	, "# cancelled 0"
	, "# skipped 0"
	, "# todo 0"
	, "# duration_ms 100"
	, ""].join("\n"));
test("a repeated caller or wrong second-build receipt cannot stand in for both independent Maven authors",()=>{
	const trial=checkWorkerTrial("first",packs,sources,tap,observations,receipts);assert.equal(trial.tap,sha256(tap));
	assert.throws(()=>checkWorkerTrial("second",packs,sources,tap,observations,{...receipts,reviewed: receipts.ordinary}));
	assert.throws(()=>checkWorkerTrial("first",packs,sources,Buffer.from(tap.toString().replaceAll(packs.reviewed.receipt,packs.ordinary.receipt)),observations,receipts));
	assert.throws(()=>checkWorkerTrial("first",packs,sources,tap,{ordinary: observations.ordinary},receipts));
});
test("both ordered job emissions and the actual dependency seed must match the original comparison",()=>{
	const trials=["first","second"].map(p=>checkWorkerTrial(p,packs,sources,tap,observations,receipts)),identity={candidate: "example",verifier: "verifier",sources,inputs: {}};
	const c={schemaVersion: 1,...identity,locked: workerSeed,trials};
	const events=trials.flatMap(t=>[t.pass+": building all three fresh releases and running both original Maven clients",t.pass+" Maven worker trial "+hash(t)]).concat("Maven worker comparison "+hash(c));
	workerComparison(c,identity,trials,events);
	assert.throws(()=>workerComparison(c,identity,trials,events.slice(1)));
	assert.throws(()=>workerComparison(c,identity,trials,events.toReversed()));
	assert.throws(()=>workerComparison({...c,locked: {}},identity,trials,events));
	assert.throws(()=>workerComparison(c,identity,[trials[0],trials[0]],events));
});

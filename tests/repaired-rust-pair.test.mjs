/** @file Rust Pair compiler input/capture checks are not installed repaired-package acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {rustPairOriginal} from "../scripts/lib/rust-pair-original.mjs";
import {pairRoutes,rustPairSites} from "../scripts/lib/candidate-rust-pair-archives.mjs";
import {rustPairBuildPins,rustPairBuildOptions,rustPairReview,rustPairRefusalPins,checkRustPairRefusal} from "../scripts/lib/repaired-rust-pair.mjs";
import {rustPairManifest,rustPairWrongOwner} from "../scripts/lib/stock-rust-pair-contract.mjs";
test("the reviewed Gauge record comes from its independently accepted Rust archive",()=>{
	const raw=readFileSync(new URL("./fixtures/candidate-rust-pair/Gauge.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),rustPairReview);assert.deepEqual(rustPairSites(ir),{record: "lean:Gauge.Pair",fields: ["lead","spare"],member: "host:meter.Box",operation: "lean:Gauge.flip",position: "field"});ir.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();assert.equal(sha256(canonicalJson(ir)),rustPairRefusalPins.review);assert.throws(()=>rustPairSites(ir));
});
test("both Gauge author routes and the independent Inspector retain exact original receipt, source, IR and archives",()=>{
	const old=rustPairOriginal();for(const route of pairRoutes)
	{
		const pin=rustPairBuildPins[route],f=old.records.semantic.releases[route];assert.deepEqual([pin.tree,pin.ir,pin.receipt,pin.binding,pin.component],[f.source,f.publicIr,f.receipt,f.binding,f.component.sha256]);
	}assert.equal(new Set(pairRoutes.map(r=>rustPairBuildPins[r].snapshot)).size,3);
});
test("all real Lake snapshots are forwarded to disjoint cache-disabled native compiler invocations",()=>{
	for(const route of pairRoutes)
	{
		const p={projectRoot: "/author",lakeSnapshot: {sha256: rustPairBuildPins[route].snapshot}},o=rustPairBuildOptions(p,route,"/release");assert.equal(o.lakeSnapshot,p.lakeSnapshot);assert.deepEqual([o.targets,o.cache],[["cargo"],{policy: "off",directory: null}]);assert.throws(()=>rustPairBuildOptions({...p,lakeSnapshot: {sha256: "0".repeat(64)}},route,"/release"));
	}
});
test("the consumer requests two application packages and no manual runtime or native binding configuration",()=>{
	assert.match(rustPairManifest,/\[dependencies\]\n"workshop"="=1\.0\.0"\ninspector="=1\.0\.0"\n\[profile/u);assert.doesNotMatch(rustPairManifest,/lean-bridge-task-runtime|path=|patch\.|host-objects|async/u);const source=readFileSync(new URL("./fixtures/rust-host-record/consumer.rs",import.meta.url));assert.equal(sha256(source),"8e5ff5e294c8d3f311fd5ef45a51106bfb7d26fd8192c7ef5fa96b068e77d7e7");assert.equal(sha256(Buffer.concat([source,Buffer.from(rustPairWrongOwner)])),"e5444462385fed7c3e9761c9e85f08e1ad8e91910538ac31d9f3861a3535428f");
});
test("the reordered-review failure must use its own real source snapshot and produce no release",()=>{
	const r={product: "f3376a057d6bef9e0a88ea157d7e21c4245dfcf9",route: "reviewed",author: "1".repeat(64),output: "2".repeat(64),targets: ["cargo"],cache: {policy: "off",directory: null},...rustPairRefusalPins,error: {name: "CanonicalBuildError",code: "host-export-contract-mismatch",message: "Reviewed API differs from compiled host exports, effects, ownership, or import identity"},noRelease: true};checkRustPairRefusal(r,new Set());assert.throws(()=>checkRustPairRefusal(r,new Set([r.author])));for(const edit of [r=>{r.noRelease=false;},r=>{r.snapshot=rustPairBuildPins.reviewed.snapshot;},r=>{r.review=rustPairReview;},r=>{r.error.message="unavailable compiler";},r=>{r.cache.policy="use";}])
	{const changed=structuredClone(r);edit(changed);assert.throws(()=>checkRustPairRefusal(changed,new Set()));}
});

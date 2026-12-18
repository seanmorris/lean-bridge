/** @file Direct-IO preflight and evidence validation tests do not count as installed repaired cases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {rustJournalOriginal,rustJournalRoute,rustJournalRoutes} from "../scripts/lib/rust-journal-original.mjs";
import {rustJournalPins,rustJournalBuildOptions} from "../scripts/lib/repaired-rust-journal.mjs";
import {checkJournalSites,journalCratePair,rustJournalManifest,rustJournalReview} from "../scripts/lib/rust-journal-contract.mjs";
const raw=readFileSync(new URL("./fixtures/candidate-rust-journal/Journal.binding-ir.json",import.meta.url)),review=JSON.parse(raw);
test("the Journal review is independently archived, with all six direct calls and distinct IO/EIO/Result channels",()=>{
	assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),rustJournalReview);checkJournalSites(review);for(const mutate of [r=>{r.declarations.find(d=>d.name==="read").failure.errors=[];},r=>{r.declarations.find(d=>d.name==="choose").resultMode="promise";},r=>{r.declarations.find(d=>d.name==="store").capabilities=[];},r=>{r.errors.find(e=>e.id==="error:EIO.Journal.choose").payload={kind: "primitive",name: "string"};}])
	{const r=structuredClone(review);mutate(r);assert.throws(()=>checkJournalSites(r));}
});
test("both Rust Journal compiler routes retain their exact original tree, receipt and component archive",()=>{
	const old=rustJournalOriginal();for(const route of rustJournalRoutes)
	{
		const pin=rustJournalPins[route],r=old.routes.find(r=>r.route===rustJournalRoute(route)),p=old.packages.find(p=>p.route===r.route);assert.deepEqual([pin.tree,pin.receipt,pin.elaboration,pin.component,rustJournalReview],[r.sourceTree,r.receipt,p.elaboration,p.archive,p.model]);
	}assert.notEqual(rustJournalPins["ordinary-source"].snapshot,rustJournalPins["reviewed-ir"].snapshot);assert.throws(()=>rustJournalRoute("derived-review"));
});
test("the original noncanonical author config must remain unchanged even though semantic config hashes are canonical",()=>{
	const source=readFileSync(new URL("./fixtures/native-sync-io/lean-bridge.exports.json",import.meta.url));assert.equal(sha256(source),rustJournalPins.configurationSource);assert.equal(sha256(canonicalJson(JSON.parse(source))),rustJournalPins.config);assert.notEqual(rustJournalPins.configurationSource,rustJournalPins.config);
});
test("cold compiler invocations forward the actual snapshot and reject a substituted snapshot",()=>{
	for(const route of rustJournalRoutes)
	{
		const prepared={projectRoot: "/author",lakeSnapshot: {sha256: rustJournalPins[route].snapshot}},options=rustJournalBuildOptions(prepared,route,"/release");assert.equal(options.lakeSnapshot,prepared.lakeSnapshot);assert.deepEqual([options.targets,options.cache],[["cargo"],{policy: "off",directory: null}]);assert.throws(()=>rustJournalBuildOptions({...prepared,lakeSnapshot: {sha256: "0".repeat(64)}},route,"/release"));
	}
});
test("Cargo asks for only journal-rs and resolves exactly one automatic shared runtime",()=>{
	assert.match(rustJournalManifest,/\[dependencies\]\njournal-rs="=1\.0\.0"\n\[profile/u);assert.doesNotMatch(rustJournalManifest,/path=|patch\.|lean-bridge-task-runtime|features/u);const old=rustJournalOriginal(),runtime={target: "cargo",ecosystem: "cargo",profile: "native-rust-io-v1",name: "lean-bridge-task-runtime",version: "1.0.0-r"+"1".repeat(64),role: "runtime",runtimeIdentity: old.routes[0].runtime,runtimeDelivery: "provided",requires: [],artifacts: [old.routes[0].artifacts[1]]};runtime.artifacts=[{...runtime.artifacts[0],path: "archives/"+runtime.name+"-"+runtime.version+".crate"}];const component={...runtime,name: "journal-rs",version: "1.0.0",role: "component",runtimeDelivery: "dependency",requires: [{ecosystem: "cargo",name: runtime.name,version: runtime.version}],artifacts: [old.routes[0].artifacts[0]]};journalCratePair([runtime,component]);for(const mutate of [r=>{r[0].profile="native-rust-task-v1";},r=>{r[1].requires=[];},r=>{r[1].name="dials";},r=>{r[0].runtimeIdentity="0".repeat(64);}])
	{const r=structuredClone([runtime,component]);mutate(r);assert.throws(()=>journalCratePair(r));}
});

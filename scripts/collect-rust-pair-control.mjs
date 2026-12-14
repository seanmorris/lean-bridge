/** @file Collect both authenticated historical Gauge authors and Inspector with independent stock Cargo executions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {rustPairOriginal} from "./lib/rust-pair-original.mjs";
import {rustPairSpec} from "./lib/candidate-rust-pair-replay.mjs";
import {rustPairReceiptHash} from "./lib/candidate-rust-pair-verification.mjs";
import {pairRoutes} from "./lib/candidate-rust-pair-archives.mjs";
import {openStockRustPair} from "./lib/stock-rust-pair.mjs";
import {checkRustPairControl,rustPairInstalledScope} from "./lib/rust-pair-installed-keys.mjs";
const [root,registry,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const read=async p=>{const b=await readFile(p),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;},old=rustPairOriginal(),origin=await read(join(root,"control/origin.json")),records={},stock={};assert.deepEqual(origin,{product: corpusCandidate,acceptance: rustPairReceiptHash,inputs: old.records.comparison.inputs,provenance: {hosted: old.hosted,log: old.log,comparison: old.comparison,upload: old.upload},semantic: old.records.semantic});for(const route of pairRoutes)
{
	const folder=join(root,"control",route),data=await read(join(folder,"data.json"));records[route]={data,opened: await openStockRustPair(join(folder,"handoff"),data,route)};
}
for(const route of ["ordinary","reviewed"])stock[route]=await read(join(root,"stock-"+route+"-control.json"));const r={schemaVersion: 1,scope: rustPairInstalledScope,product: corpusCandidate,verifier: rustPairSpec.verifier,sources: origin.inputs.sources,registry: await read(join(registry,"dependencies.json")),provenance: {kind: "authenticated-historical-control",acceptance: rustPairReceiptHash,...origin.provenance},records,stock};checkRustPairControl(r);const raw=canonicalJson(r);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both source-free stock Rust Gauge/Inspector controls "+sha256(raw));

import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
// This explicit preflight needs the frozen candidate objects. Default CI does not fetch history for it.
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {rustPairInputs} from "../../scripts/lib/candidate-rust-pair-inputs.mjs";
const cache=new Map();
const read=p=>{if(!cache.has(p))cache.set(p,execFileSync("git",["show",corpusCandidate+":"+p]));return cache.get(p);};
test("the Rust record publisher, independent inspector and original downstream caller are frozen together",()=>{
	const result=rustPairInputs(read);assert.equal(result.target,"cargo");assert.equal(Object.keys(result.sources).length,20);
	assert.notEqual(result.history.default.ordinary.tree,result.peer.tree);assert.notEqual(result.history.default.reviewed.tree,result.peer.tree);
	for(const name of ["tests/fixtures/rust-host-record/Inspector.lean","tests/helpers/rust-host-installed-app.mjs","tests/fixtures/dotnet-host-record/Workshop.lean",
		"tests/fixtures/rust-host-record/consumer.rs","docs/evidence/rust-host-record-20261126/peer.package-set.json"]){
		assert.throws(()=>rustPairInputs(p=>p===name?Buffer.concat([read(p),Buffer.from("\n")]):read(p)));
	}
	const replace=(file,edit)=>p=>{if(p!==file)return read(p);const r=JSON.parse(read(p));edit(r);return Buffer.from(JSON.stringify(r));};
	const exec="docs/evidence/rust-host-record-20261126/reviewed.execution.json";
	assert.throws(()=>rustPairInputs(replace(exec,r=>{r.peerReceiptSha256=r.packageSetSha256;})));
	assert.throws(()=>rustPairInputs(replace(exec,r=>{r.observations.reverse();})));
});

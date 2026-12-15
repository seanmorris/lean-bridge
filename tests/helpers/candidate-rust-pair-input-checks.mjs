/** @file Check the original Rust pair inputs and their independently installed field evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
// This explicit preflight needs the frozen candidate objects. Default CI does not fetch history for it.
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {rustPairInputs,rustPairOrders,rustPairOutput} from "../../scripts/lib/candidate-rust-pair-inputs.mjs";
import {pairHash as hash} from "../../scripts/lib/candidate-rust-pair-archives.mjs";
import {rustPairReceiptKeys} from "../../scripts/lib/candidate-rust-pair-receipt.mjs";
import {rustPairOrigin,rustPairSpec} from "../../scripts/lib/candidate-rust-pair-replay.mjs";
const cache=new Map();
const read=p=>{if(!cache.has(p))cache.set(p,execFileSync("git",["show",corpusCandidate+":"+p]));return cache.get(p);};
test("the Rust record publisher, independent inspector and original downstream caller are frozen together",()=>{
	const result=rustPairInputs(read);assert.equal(result.target,"cargo");assert.equal(Object.keys(result.sources).length,20);
	assert.notEqual(result.history.default.ordinary.tree,result.peer.tree);assert.notEqual(result.history.default.reviewed.tree,result.peer.tree);
	for(const name of [
		"tests/fixtures/rust-host-record/Inspector.lean"
		, "tests/helpers/rust-host-installed-app.mjs"
		, "tests/fixtures/dotnet-host-record/Workshop.lean"

		, "tests/fixtures/rust-host-record/consumer.rs"
		, "docs/evidence/rust-host-record-20261126/peer.package-set.json"]){
		assert.throws(()=>rustPairInputs(p=>p===name?Buffer.concat([read(p),Buffer.from("\n")]):read(p)));
		}
	const replace=(file,edit)=>p=>{if(p!==file)return read(p);const r=JSON.parse(read(p));edit(r);return Buffer.from(JSON.stringify(r));};
	const exec="docs/evidence/rust-host-record-20261126/reviewed.execution.json";
	assert.throws(()=>rustPairInputs(replace(exec,r=>{r.peerReceiptSha256=r.packageSetSha256;})));
	assert.throws(()=>rustPairInputs(replace(exec,r=>{r.observations.reverse();})));
});
test("only the two directly observed Rust fields survive an authenticated downstream replay",()=>{
	const inputs=rustPairInputs(read),support=hash("support"),asset=(name,key)=>({path: "archives/"+name+".crate",bytes: 23,sha256: hash(key)})
		, runtime=asset("runtime","sdk"),crates={},releases={},clients={},fresh={},routes={};
	const contract={record: "lean:Gauge.Pair",fields: ["lead","spare"],member: "host:meter.Box",operation: "lean:Gauge.flip",position: "field"};
	for(const route of ["peer","ordinary","reviewed"])
	{
		const peer=route==="peer",name=peer?"inspector":"workshop",component=asset(name,route);
		const f={
			runtime
			, support
			, compiler: hash("compiler")
			, component
			, contract: peer?null:contract
			, componentIdentity: hash(name+route)
			, receipt: hash(route)
			, source: peer?inputs.peer.tree:inputs.history.default[route].tree
			, reviewed: route==="reviewed"?inputs.reviewedInput:null};releases[route]=f;
		for(const a of [runtime,component])crates[a.sha256+".crate"]={name: a.path.slice(9),bytes: a.bytes};
		if(peer)continue;
		const graph={provider: "1.0.0-r"+support,lock: hash("lock"),registry: hash("registry")};
		clients[route]=rustPairOrders.map(order=>({order,client: inputs.clients.rust.sha256,cold: rustPairOutput(order),relocated: rustPairOutput(order),graph,wrongOwnerRejected: true}));
		fresh[route]={calls: structuredClone(clients[route]),binary: hash("fresh-"+route)};
		routes[route]=hash({workshop: f,peer: releases.peer,clients: clients[route]});
	}
	const semantic={releases,crates,clients},tools={cargo: hash("cargo"),rustc: hash("rustc")};
	const c={
		candidate: corpusCandidate,verifier: rustPairSpec.verifier,inputs,tools
	, trials: ["first","second"].map(pass=>({pass,routes,semantic: hash(semantic)
		, original: {tap: hash(pass),binaries: {ordinary: hash(pass+"1"),reviewed: hash(pass+"2")}}}))};
	const authority={comparison: hash(c),builds: {first: routes,second: routes},log: hash("log"),upload: {id: 1,bytes: 100,digest: "sha256:"+hash("zip")}};
	const r={
		candidate: corpusCandidate
		, schemaVersion: 1
		, scope: "installed-rust-gauge-pair-fields"
		, producer: rustPairSpec.verifier
		, hosted: {...rustPairOrigin,attempt: 1}
		, comparison: authority.comparison
		, log: authority.log
		, upload: authority.upload
		, tools
		, records: {comparison: c,semantic,fresh}};
	assert.deepEqual(rustPairReceiptKeys(r,authority),["rust/host-object/ordinary-source/field","rust/host-object/reviewed-ir/field"]);
	for(const change of [
		v=>{v.records.fresh.reviewed.calls.pop();}
		, v=>{v.records.fresh.ordinary.calls[1].wrongOwnerRejected=false;}
		, v=>{v.records.fresh.reviewed.calls[0].relocated="cold only";}
		, v=>{v.records.semantic.releases.reviewed.contract.fields=["lead"];}
		, v=>{v.records.semantic.releases.peer.source=v.records.semantic.releases.ordinary.source;}
		, v=>{v.upload.id++;},v=>{v.records.comparison.trials.reverse();}]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>rustPairReceiptKeys(bad,authority));
		}
});

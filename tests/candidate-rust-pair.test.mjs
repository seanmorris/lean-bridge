/** @file Check the shared provider used by two installed Rust components. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {rustPairRegistry,rustPairSites} from "../scripts/lib/candidate-rust-pair-archives.mjs";
import {checkRustPairOrder} from "../scripts/lib/candidate-rust-pair-replay.mjs";
import {rustPairReplaySpec} from "../scripts/lib/candidate-rust-pair-verification.mjs";
const named=id=>({kind: "named",id});
test("independent Rust receipt follows both relocated author routes exactly once",()=>{
	const msg=r=>r+": authenticated both Rust Gauge builds and reinstalled both Cargo caller orders cold and relocated";
	const events=[msg("ordinary"),msg("reviewed"),"Verified independent Rust Pair receipt "+sha256("receipt")];
	assert.equal(rustPairReplaySpec.checkOrder(events).comparison,sha256("receipt"));
	for(const bad of [events.slice(1),events.toReversed(),[...events,events[1]],events.with(1,msg("peer")),events.with(2,"Verified independent Rust Pair receipt bad")])
		assert.throws(()=>rustPairReplaySpec.checkOrder(bad));
});
test("the hosted Rust replay requires both complete and matching clean build windows in order",()=>{
	const events=["first","second"].flatMap(pass=>["Rust pair "+pass+" clean build started"
		, ...["ordinary","reviewed"].map(r=>"Rust pair "+pass+"/"+r+" verified "+sha256(r))]);
	events.push("Verified installed Rust pair fields "+sha256("comparison"));
	assert.equal(checkRustPairOrder(events).series.second.reviewed,sha256("reviewed"));
	for(const invalid of [events.slice(1),events.toReversed(),[...events,events[2]],events.map(e=>e.replace("second/ordinary verified "+sha256("ordinary"),"second/ordinary verified "+sha256("wrong")))])
		assert.throws(()=>checkRustPairOrder(invalid));
});
test("Rust field credit requires both Box members of the actual borrowed and returned Gauge.Pair",()=>{
	const record="lean:Gauge.Pair",box="host:meter.Box",fields=["lead","sample","sequence","spare"].map((name,i)=>({
		name,mutability: "immutable"
		, type: i===0||i===3?named(box):{kind: "primitive",name: i===1?"bytes":"nat"}}));
	const ir={schemaVersion: 4
	, types: [{id: record,kind: "record",representation: "owned",aggregate: {ownership: "lease"},fields}
		, {id: box,kind: "resource",representation: "identity",host: {targets: ["rust"]}}]
		, declarations: [{id: "lean:Gauge.flip",source: {declaration: "Gauge.flip"}
		, parameters: [{type: named(record),ownership: "borrow"}]
		, result: {type: named(record),ownership: "lease"}}]};
	assert.deepEqual(rustPairSites(ir),{record,fields: ["lead","spare"],member: box,operation: "lean:Gauge.flip",position: "field"});
	for(const change of [
		d=>d.types.push(d.types[0])
		, d=>{d.types[1].host.targets=["jvm"];}
		, d=>d.types[0].fields.reverse()
		, d=>{d.types[0].fields[3].type=named(record);}

		, d=>{d.declarations[0].parameters[0].type=named(box);}
		, d=>{d.declarations[0].result.ownership="borrow";}]){
		const bad=structuredClone(ir);change(bad);assert.throws(()=>rustPairSites(bad));
		}
});
test("Cargo must resolve both independent crates to the same automatic, checksum-locked host provider",()=>{
	const support=sha256("support"),runtime="lean-bridge-task-runtime",app="host-consumer",registry="registry+https://github.com/rust-lang/crates.io-index";
	const rt={sha256: sha256("runtime")},component=name=>({support,runtime: rt,component: {sha256: sha256(name)}}),workshop=component("workshop"),inspector=component("inspector");
	const packages=[{name: app,source: null},...["workshop","inspector",runtime,"sha2"].map(name=>({name,source: registry}))].map(p=>({...p,id: "pkg:"+p.name,version: p.name===runtime?"1.0.0-r"+support:"1.0.0"}));
	const p=n=>packages.find(q=>q.name===n),dependencies={[app]: ["workshop","inspector"],workshop: [runtime],inspector: [runtime],[runtime]: ["sha2"],sha2: []};
	const m={packages,resolve: {root: p(app).id,nodes: packages.map(v=>({id: v.id,features: v.name===runtime?["host-objects"]:[],deps: dependencies[v.name].map(n=>({pkg: p(n).id}))}))}};
	const lock=Buffer.from(packages.filter(q=>q.source).map(q=>'[[package]]\nname = "'+q.name+'"\nversion = "'+q.version+'"\nsource = "'+registry+'"\nchecksum = "'+(q.name===runtime?rt.sha256:sha256(q.name))+'"\n').join("\n"));
	assert.equal(rustPairRegistry(lock,m,workshop,inspector).lock,sha256(lock));
	for(const change of [
		d=>d.resolve.nodes[0].deps.push({pkg: p(runtime).id})
		, d=>{d.resolve.nodes[2].deps=[];}
		, d=>d.packages.push({...p(runtime),version: "another"})
		, d=>{d.packages[1].source=null;}
		, d=>{d.resolve.nodes[3].features.push("async");}]){
		const bad=structuredClone(m);change(bad);assert.throws(()=>rustPairRegistry(lock,bad,workshop,inspector));
		}
	assert.throws(()=>rustPairRegistry(lock,m,workshop,{...inspector,runtime: {sha256: sha256("wrong")}}));
	assert.throws(()=>rustPairRegistry(Buffer.from(lock.toString().replace(sha256("workshop"),sha256("other"))),m,workshop,inspector));
});

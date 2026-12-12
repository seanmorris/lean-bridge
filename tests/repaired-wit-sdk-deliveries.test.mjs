/** @file Require all libraries to remain with each physically relocated public application. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {compareWitReinstall,repairedWitInventory,witSdkParents} from "../scripts/lib/repaired-wit-deliveries.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url)),raw=read("package-repair-f3376a0/wit-sdk-install-controls.json");
test("eight WIT SDK installs reproduce the original public calls with the old installation path reoccupied",()=>{
	assert.equal(sha256(raw),"264e4b7160a950b0a45b8d7199280d730f8b2e4b765e14b892f4a5642abc9c21");
	const {scope,suites}=JSON.parse(raw),ids=new Set();assert.equal(scope,"historical-wit-sdk-controls");assert.deepEqual(Object.keys(suites).sort(),Object.keys(witSdkParents).sort());
	for(const [suite,{parent,upload,fresh}] of Object.entries(suites))
	{
		const prior=read("successor-c601940/wit-sdk/"+suite+"-hosted.json"),old=JSON.parse(prior);
		assert.deepEqual([sha256(prior),upload],[parent,old.hosted.upload]);for(const id of old.observedPositions)ids.add(id);
		const r={...old,fresh,scope: "historical-wit-install-control"};const d=compareWitReinstall(suite,prior,r,true);assert.deepEqual(d.map(x=>x.changed),[[],[]]);
		assert.throws(()=>compareWitReinstall(suite,prior,r),"Historical evidence cannot qualify a repaired SDK");
		for(const change of [
			s=>s.rows[0].stages.pop()
			, s=>{s.rows[1].decoy=s.rows[1].archive;}
			, s=>{s.rows[0].stages[2].observed.checks--;}
			, s=>{s.rows[0].stages[1].selected["lib/libwasmtime.so"]="0".repeat(64);}
			, s=>s.rows.reverse()
		]){const bad=structuredClone(fresh);change(bad);assert.throws(()=>compareWitReinstall(suite,prior,{...r,fresh: bad},true));}
	}
	assert.equal(ids.size,264);
});
test("four repaired WIT jobs qualify 264 distinct positions on the original first attempt",()=>{
	const bytes=read("package-repair-f3376a0/wit-sdk.json"),r=JSON.parse(bytes);
	assert.equal(sha256(bytes),"7ceb7b81bed6a9f89d799006bb030eaf4b0aa5a8777d5d830349ae8846260f64");
	const parents=Object.fromEntries(Object.keys(witSdkParents).map(k=>[k,read("successor-c601940/wit-sdk/"+k+"-hosted.json")]));
	assert.equal(repairedWitInventory(parents,r).length,264);
	for(const change of [
		s=>{s.suites["wit-collections"].hosted.job=s.suites["wit-compounds"].hosted.job;}
		, s=>{s.suites["wit-callables"].hosted.digest="sha256:"+"a".repeat(64);}
		, s=>{s.suites["wit-callables"].fresh.rows[0].stages[2].selected={};}
		, s=>{s.suites["wit-compounds"].observedPositions.pop();}
		, s=>{delete s.suites["wit-structured-callables"];}
		, s=>{s.positions.push("wit-wasi/fin/reviewed-ir/callback-result");}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>repairedWitInventory(parents,bad));
	}
});

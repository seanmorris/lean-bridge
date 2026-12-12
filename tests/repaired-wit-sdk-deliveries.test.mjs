/** @file Require all libraries to remain with each physically relocated public application. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {compareWitReinstall,witSdkParents} from "../scripts/lib/repaired-wit-deliveries.mjs";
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

/** @file Check both installations for each portable default-argument signature. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {portableDefaultKeys,addPortableDefaultCells} from "../../scripts/lib/candidate-portable-defaults-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("portable-defaults")),ledger=JSON.parse(read("ledger"));
test("six portable optional signatures require the original compiler calls, both builds and both interpreters",()=>{
	const m=new Map();assert.equal(addPortableDefaultCells(m,ledger,read),6);
	assert.deepEqual([...m.keys()].sort(),["python","ruby","rust"].flatMap(h=>["ordinary-source","reviewed-ir"].map(a=>h+"/optional-parameter/"+a+"/signature")));
	const repeat=new Map([[portableDefaultKeys(r).at(-1),"prior"]]);assert.throws(()=>addPortableDefaultCells(repeat,ledger,read));assert.equal(repeat.size,1);
});
test("lost typed rejection, wrong vendor, substituted installer or changed default invalidates the entire receipt",()=>{
	for(const mutate of [
		v=>{const n=v.records["ordinary-source"].first.trial.clients.rust[0].probes;n.errors[1]=n.errors[0];}
		, v=>{v.contract.present=v.contract.maybe;}

		, v=>{v.records["reviewed-ir"].first.packages.rust.vendor.archive="a".repeat(64);}
		, v=>{v.records["ordinary-source"].first.trial.clients.python.pop();}
		, v=>{v.records["ordinary-source"].second=v.records["reviewed-ir"].second;}
		, v=>{v.groups["reviewed-ir"].trials.reverse();}
		, v=>{v.records["reviewed-ir"].first.trial.release.component.authenticatedDefaults=0;}
	]){const b=structuredClone(r);mutate(b);assert.throws(()=>portableDefaultKeys(b));}
});

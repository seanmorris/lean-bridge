/** @file Check real collections and compounds deployments, including the path selected after the original prefix is reoccupied. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {nativeValueDeliveries,valueParents} from "../scripts/lib/repaired-native-value-deliveries.mjs";
import {repairedNativeValueInventory} from "../scripts/lib/repaired-native-value-inventory.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
test("the eight clean native value deployments need distinct author routes and both unchanged stock clients",()=>{
	const bytes=read("package-repair-f3376a0/native-value-install-controls.json"),bundle=JSON.parse(bytes);
	assert.equal(sha256(bytes),"c002a2f6c232822762ee212cc36c70dee85fb2ae0c0bf78310acc0a702d8f0d0");
	assert.equal(bundle.scope,"historical-native-value-controls");assert.deepEqual(Object.keys(bundle.suites).sort(),Object.keys(valueParents).sort());
	for(const [suite,r] of Object.entries(bundle.suites))
	{
		const prior=read("successor-c601940/native-values/"+suite+"-hosted.json"),check=x=>nativeValueDeliveries(prior,x,true);
		assert.equal(check(r).length,4);assert.throws(()=>nativeValueDeliveries(prior,r,false));
		for(const change of [
			x=>{x.fresh.reverse();}
			, x=>{x.fresh[0].trial.reoccupied.pkg.providers=x.fresh[0].trial.installed.pkg.providers;}
			, x=>{delete x.fresh[3].trial.relocated.config;}
			, x=>{x.fresh[1].selected["libleanshared.so"]=x.log;}
			, x=>{x.fresh[2].trial.caller=x.fresh[3].trial.caller;}
			, x=>{x.hosted.upload++;}
		]){
			const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
		}
	}
});
test("native value receipts cannot duplicate another upload or count existing positions again",()=>{
	const bundle=JSON.parse(read("package-repair-f3376a0/native-values.json"));
	const parents=Object.fromEntries(Object.keys(valueParents).map(s=>[s,read("successor-c601940/native-values/"+s+"-hosted.json")]));
	const existing=new Set(bundle.positions.filter(p=>/\/(?:option|tuple|result)\/[^/]+\/(?:result|parameter)$/u.test(p)));
	const check=b=>repairedNativeValueInventory(parents,b,existing);
	const ids=check(bundle);assert.equal(existing.size,24);assert.equal(ids.length,96);assert.ok(ids.every(p=>!existing.has(p)));
	for(const mutate of [
		b=>{b.suites.compounds.hosted=b.suites.collections.hosted;}
		, b=>{b.suites.collections.product=b.suites.collections.verifier;}
		, b=>{b.suites.collections.hosted.digest=b.suites.compounds.hosted.digest;}
		, b=>{b.suites.compounds.changes[0].current=b.suites.compounds.log;}
		, b=>{delete b.suites.compounds.fresh[0].trial.relocated.config;}
		, b=>{b.positions.push(b.positions[0]);}
	]){
		const bad=structuredClone(bundle);mutate(bad);assert.throws(()=>check(bad));
	}
	assert.throws(()=>repairedNativeValueInventory(parents,bundle,new Set()));
});

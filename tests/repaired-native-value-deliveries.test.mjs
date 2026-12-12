/** @file Check real collections and compounds deployments, including the path selected after the original prefix is reoccupied. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {nativeValueDeliveries,valueParents} from "../scripts/lib/repaired-native-value-deliveries.mjs";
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

/** @file Exercise the release verifier against the four actual earlier oracle uploads and their fresh consumer programs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkOracleScriptedDelivery,compareNativeOracleDelivery} from "../scripts/lib/repaired-native-oracle-deliveries.mjs";
import {nativeOracleInputPins} from "../scripts/lib/repaired-native-oracle-inputs.mjs";
import {repairedNativeOracleInventory,repairedOracleUploads} from "../scripts/lib/repaired-native-oracle-inventory.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
test("two applications must agree on the same route; only previously missing positions count",()=>{
	const b=JSON.parse(read("package-repair-f3376a0/native-oracles.json")),parents={};
	for(const pair of Object.keys(repairedOracleUploads))
	{
		const f=pair.replace("/","-")+"-hosted.json";parents[pair]=["","scripted-oracle/"].map(dir=>read("successor-c601940/"+dir+f));
	}
	const fresh=b.positions.filter(id=>/^(python|ruby)\/(bool|int|nat|string)\/[^/]+\/field$/u.test(id));
	const existing=new Set(b.positions.filter(id=>!fresh.includes(id))),check=x=>repairedNativeOracleInventory(parents,x,existing);
	assert.equal(fresh.length,16);assert.deepEqual(check(b),fresh);
	for(const mutate of [
		x=>{delete x.suites["shop/ordinary-source"];}
		, x=>{x.suites["shop/reviewed-ir"]=x.suites["shop/ordinary-source"];}
		, x=>{x.suites["telemetry/reviewed-ir"].r.hosted.upload=x.suites["shop/reviewed-ir"].r.hosted.upload;}
		, x=>{x.suites["telemetry/ordinary-source"].r.product=JSON.parse(parents["telemetry/ordinary-source"][0]).product;}
		, x=>{x.suites["telemetry/ordinary-source"].r.namedScripts.python.trials[0].stages.pop();}
		, x=>{x.positions.push(x.positions[0]);}
	]){
		const changed=structuredClone(b);mutate(changed);assert.throws(()=>check(changed));
	}
	existing.add(fresh[0]);assert.throws(()=>check(b));
});
test("both Python floors and the Ruby install reproduce all values and errors after the packages move",()=>{
	const raw=read("package-repair-f3376a0/scripted-oracle-install-controls.json"),b=JSON.parse(raw);
	assert.equal(sha256(raw),"2ddeeb934c10c22a764a58e251cf3bf558b2ff63e71c5ed9dbff232f5ad39ea9");
	assert.equal(b.scope,"historical-scripted-oracle-controls");assert.deepEqual(Object.keys(b.suites).sort(),Object.keys(nativeOracleInputPins).sort());
	for(const [key,r] of Object.entries(b.suites))
	{
		const old=read("successor-c601940/scripted-oracle/"+key.replace("/","-")+"-hosted.json"),check=x=>checkOracleScriptedDelivery(old,x,true);
		assert.equal(check(r).length,82);assert.throws(()=>checkOracleScriptedDelivery(old,r,false));
		for(const change of [
			x=>{x.namedScripts.python.trials.pop();}
			, x=>{x.namedScripts.python.trials[1].resolution.selected[0].requested=false;}
			, x=>{x.namedScripts.ruby.trials[0].stages[1].observation=x.receipt;}
			, x=>{x.namedScripts.ruby.trials[0].request=x.namedScripts.python.trials[0].request;}
			, x=>{x.namedScripts.ruby.observation.results.pop();}
			, x=>{x.hosted.upload++;}
			, x=>{x.namedScripts.perl=x.namedScripts.ruby;}
		]){
			const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
		}
	}
});
test("both stock linkers load the moved SDK for each C and C++ oracle; a historical control cannot qualify the repair",()=>{
	const bytes=read("package-repair-f3376a0/native-oracle-controls.json"),{scope,suites}=JSON.parse(bytes);assert.equal(sha256(bytes),"6d9ea8709ea8b85d6da0d6adb71433068c013ce4d4eece837f13d5553e844739");
	assert.equal(scope,"historical-native-oracle-controls");assert.deepEqual(Object.keys(suites).sort(),Object.keys(nativeOracleInputPins).sort());
	for(const [pair,{parent,scriptedParent,upload,reinstalls}] of Object.entries(suites))
	{
		const name=pair.replace("/","-")+"-hosted.json",old=read("successor-c601940/"+name),sc=read("successor-c601940/scripted-oracle/"+name);
		const o=JSON.parse(old),s=JSON.parse(sc);assert.deepEqual([parent,scriptedParent,upload],[sha256(old),sha256(sc),o.hosted.upload]);
		const r={...o,reinstalls,scope: "historical-native-oracle-install-control",log: s.log,runs: s.runs,scripted: s.installs};
		assert.deepEqual(compareNativeOracleDelivery(old,sc,r,true).map(d=>d.changed),[false,false]);
		assert.throws(()=>compareNativeOracleDelivery(old,sc,r,false));
		for(const change of [
			x=>{x.cpp.row.caller=x.c.row.caller;}
			, x=>{x.c.trial.reoccupied.pkg.providers["libgmp.so.10"]="installed sdk/lib/libgmp.so.10";}
			, x=>{x.c.trial.installed.config.search[0].paths=["/usr/lib"];}
			, x=>{x.cpp.trial.relocated.config.stdout="f".repeat(64);}
			, x=>{delete x.c.trial.reoccupied.config;}
		]){
			const bad=structuredClone(reinstalls);change(bad);assert.throws(()=>compareNativeOracleDelivery(old,sc,{...r,reinstalls: bad},true));
		}
	}
});

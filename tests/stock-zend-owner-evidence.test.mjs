import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendOwnerBuildControl,zendOwnerCalls} from "../scripts/lib/repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp,unpackZendOwnerStock,zendOwnerStockControls} from "../scripts/lib/stock-zend-owner-evidence.mjs";
import {compareZendOwnerSites} from "../scripts/lib/zend-owner-sites.mjs";
import {installedZendOwnerPackageLocks,matchZendOwnerPackageLocks,originalZendOwnerLocks} from "../scripts/lib/stock-zend-owner-locks.mjs";
import {qualifyStockZendOwnerDeliveries} from "../scripts/lib/stock-zend-owner-qualification.mjs";

test("even all four passing historical PHP-Wasm apps cannot qualify a missing or stale repaired owner build",async()=>{
	const rows=[];for(const [route,pin] of Object.entries(zendOwnerStockControls)){
		const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-"+route+".json.gz",import.meta.url));rows.push(unpackZendOwnerStock(b,pin));
	}
	const h={run:49092726266,job:151012691831,attempt:1,verifier:"a6b5d248d71534a4cee457434256fd92533b1dc2",upload:1,bytes:1,digest:"sha256:"+"0".repeat(64),log:"1".repeat(64)};
	await assert.rejects(qualifyStockZendOwnerDeliveries({},rows.slice(1),h,new Set()),assert.AssertionError);
	await assert.rejects(qualifyStockZendOwnerDeliveries({},rows,h,new Set()),assert.AssertionError);
	await assert.rejects(qualifyStockZendOwnerDeliveries({},rows,{...h,job:150995630929},new Set()),assert.AssertionError);
});

test("collections runtime filename alone reproduces all four ownership digests rejected in job 150995630929",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-ordinary-full.json.gz",import.meta.url));
	const {callers:c,record}=unpackZendOwnerStock(raw,zendOwnerStockControls["ordinary-full"]),x=c.crossRuntime;
	const original="liblean_bridge_php_wasm_copied_488de83b725bba40a9b4.so",collections="liblean_bridge_php_wasm_copied_9912a1151650d70bccc1.so";
	const s=JSON.parse(JSON.stringify(record.app.stages.installed),(_k,v)=>v===original?collections:v);
	const browser=(b,rows)=>({observations:b.observations.map(({count,...ref},i)=>({...ref,executions:rows[i]}))});
	const calls=zendOwnerCalls({...c,executions:s.node,browser:browser(c.browser,s.browser),crossRuntime:{...x,executions:s.peerNode,browser:browser(x.browser,s.peerBrowser)}},"full");
	assert.deepEqual(calls,{...record.row.calls,primaryNode:"92c246aa80cc38033099213af3fd3b49812b94b8801380bfa766ddc6f9fa4b2f",primaryBrowser:"56658b9aa698fac19ed4f93db09f3e81b4423de09b866cf10d616cc1a3f957ea",
		peerNode:"7b9560bc338a3ab72e406110eaaa486d4d0c242a7ea1821ff7297154fa841582",peerBrowser:"ec753759ab86c1fe3bc5e6ad02ee12f009728a33ccea5b7b533e0f13c65da521"});
	assert.notDeepEqual(calls,record.row.calls);
});

test("PHP-Wasm ownership comparison binds proof and shape sites to the installed primary and peer packages",async()=>{
	const load=async suffix=>JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-php-wasm"+suffix+".json",import.meta.url)));
	const prior={accepted:await load(""),shapes:await load("-shapes"),proof:await load("-proof")},builds=await zendOwnerBuildControl();
	const check=(v,b=builds)=>compareZendOwnerSites(prior,v,b.rows);
	check(prior);
	for(const edit of [
		v=>v.shapes.rows[0].peerReceipt=v.shapes.rows[0].receipt,
		v=>v.proof.rows[0].npm=v.proof.rows[0].composer,
		v=>v.shapes.rows[0].checks--,
		v=>v.proof.rows[0].erased="quota",
		v=>v.accepted.producer.routes[0].checks.node.pop(),
		v=>v.proof.rows.pop()
	]){
		const v=structuredClone(prior);edit(v);
		// Rehash the projections so broken provenance isn't the only reason a mutation fails.
		v.shapes.accepted=v.proof.accepted=sha256(canonicalJson(v.accepted));v.proof.shapes=sha256(canonicalJson(v.shapes));
		assert.throws(()=>check(v));
	}
	const wrong=structuredClone(builds);wrong.rows["reviewed-full"].primary=wrong.rows["ordinary-full"].primary;
	assert.throws(()=>check(prior,wrong));
});

for(const [route,pin] of Object.entries(zendOwnerStockControls))
test(route+": primary and paired PHP-Wasm installs preserve all 80 Node and Chromium calls after moving",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-"+route+".json.gz",import.meta.url));
	const r=unpackZendOwnerStock(raw,pin);
	const old=await zendOwnerBuildControl(),check=value=>checkHistoricalZendOwnerApp(value,old);check(r);
	const a=r.record.app;assert.equal(a.route,route);const s=a.stages.installed;
	const locks=installedZendOwnerPackageLocks(a);
	assert.equal(sha256(canonicalJson(locks)),originalZendOwnerLocks[route]);matchZendOwnerPackageLocks(a,locks);
	for(const [manager,field] of [["npm","integrity"],["npm","files"],["composer","shasum"]]){
		const changed=structuredClone(a);
		for(const kind of ["primary","pair"]){
			const m=changed.installs[kind][manager],name=Object.keys(a.installs.primary[manager].direct)[0];
			m.packages[name][field]=m.packages[name][field].replace(/.$/u,"!");
		}
		assert.throws(()=>matchZendOwnerPackageLocks(changed,locks));
	}
	assert.deepEqual([s.node.length,s.browser.flat().length,s.peerNode.length,s.peerBrowser.flat().length],[8,8,32,32]);
	for(const edit of [
		x=>delete x.installs.pair.npm.packages["@lean-bridge-test/owned-checked-record-peer"],
		x=>x.installs.primary.npm.direct["php-wasm"]="0.1.0",
		x=>x.installs.pair.composer.packages["brick/math"].shasum="a".repeat(40),
		x=>x.stages.installed.node[0].requestRecovery=false,
		x=>x.stages.installed.peerNode[0].first.observed.rejections--,
		x=>x.stages.installed.peerBrowser[0].pop(),
		x=>x.stages.installed.browser[0][0].requests=[]
	]){
		const bad=structuredClone(r);edit(bad.record.app);
		bad.record.app.stages.relocated=sha256(canonicalJson(bad.record.app.stages.installed));assert.throws(()=>check(bad));
	}
	const stale=structuredClone(r);stale.record.app.stages.relocated="f".repeat(64);assert.throws(()=>check(stale));
});

/** @file Check PHP-Wasm ownership evidence against paired application contexts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendOwnerBuildControl,zendOwnerCalls} from "../scripts/lib/repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp,unpackZendOwnerStock,zendOwnerStockControls} from "../scripts/lib/stock-zend-owner-evidence.mjs";
import {compareZendOwnerSites} from "../scripts/lib/zend-owner-sites.mjs";
import {diffZendOwnerContext} from "../scripts/lib/zend-owner-context-audit.mjs";
import {installedZendOwnerPackageLocks,matchZendOwnerPackageLocks,originalZendOwnerLocks} from "../scripts/lib/stock-zend-owner-locks.mjs";
import {checkStockZendOwnerDelivery,qualifyStockZendOwnerDeliveries,retainedZendOwnerDeliveries} from "../scripts/lib/stock-zend-owner-qualification.mjs";

test("the ownership index rejects repacked deliveries even if their JSON and claimed checksums agree",async()=>{
	const file=name=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
	const {packets,positions}=await retainedZendOwnerDeliveries(file,new Set());
	assert.equal(packets.length,4);
	assert.equal(new Set(positions).size,24);
	const indexName="zend-owner-stock-index.json";
	for(const {route} of packets)
	{
		const path="zend-owner-delivery-"+route+".json.gz";
		const original=await file(path),changed=Buffer.from(original);
		changed[4]^=1; // Only the gzip header timestamp; the decoded archive is identical.
		assert.deepEqual(gunzipSync(changed),gunzipSync(original));
		const read=name=>name===path?changed:file(name);
		await assert.rejects(retainedZendOwnerDeliveries(read,new Set()),{
			actual: sha256(changed),expected: sha256(original)
		});
		const index=JSON.parse(await file(indexName));
		index.deliveries[route]=sha256(changed);
		const both=name=>name===indexName?Buffer.from(canonicalJson(index)):read(name);
		await assert.rejects(retainedZendOwnerDeliveries(both,new Set()),/Changed ownership index/u);
	}
});

for(const [route,pin] of Object.entries({
	"ordinary-full": "b5816c9944d5096815cb07c0f0f7c7310dbce6d4020a27e35ff39686e45c42a1"
	, "ordinary-result-only": "f6e7e6f654dad944e8e2f30458f72455d8ed9a111da1288ce1a6a6277ac9d882"
}))test(route+": fresh installations use the authenticated repaired ownership packages and survive relocation",async()=>{
	const file=n=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+n,import.meta.url));
	const p=unpackZendOwnerStock(await file("zend-owner-delivery-"+route+".json.gz"),pin);assert.equal(p.route,route);
	const sites=JSON.parse(await file("zend-owner-repaired-sites.json")),old=await zendOwnerBuildControl();
	await checkStockZendOwnerDelivery(p,sites,old);
	for(const edit of [v=>v.record.app.stages.relocated=v.prior,v=>v.locks.receipts.peer=v.locks.receipts.primary,v=>v.route=route==="reviewed-full"?"ordinary-full":"reviewed-full"])
{
		const bad=structuredClone(p);edit(bad);await assert.rejects(checkStockZendOwnerDelivery(bad,sites,old));
}
	await assert.rejects(qualifyStockZendOwnerDeliveries(sites,[p],sites.origin,new Set()));
});

test("paired context diff preserves every observation, request identity, binary and package shape",()=>{
	const original={
		peer: {receipt: {phpHeadersSha256: "old"},model: {weight: 1}}
		, executions: [{accepted: true}]
		, browser: {observations: [{executions: [{requests: [{path: "contexts-bundled/consumer.mjs",sha256: "a",bytes: 12}]}]}]}};
	const after=structuredClone(original);after.peer.receipt.phpHeadersSha256="new";after.browser.observations[0].executions[0].requests[0].sha256="b";
	const d=diffZendOwnerContext(original,after);assert.equal(d.changed,2);assert.notEqual(d.before,d.after);
	const swapped=diffZendOwnerContext(after,original);assert.notEqual(d.delta,swapped.delta);
	for(const edit of [
		v=>v.executions[0].accepted=false,v=>v.peer.model.weight++,v=>v.executions=[]

		, v=>v.peer.receipt.extra=1
		, v=>v.browser.observations[0].executions[0].requests[0].path="other.mjs"]){
		const bad=structuredClone(after);edit(bad);assert.throws(()=>diffZendOwnerContext(original,bad));
		}
	const different=structuredClone(original);different.browser.observations[0].executions[0].requests[0].path="engine.wasm";
	const changed=structuredClone(different);changed.browser.observations[0].executions[0].requests[0].sha256="b";
	assert.throws(()=>diffZendOwnerContext(different,changed),/unexpected changed browser asset/u);
});

test("even all four passing historical PHP-Wasm apps cannot qualify a missing or stale repaired owner build",async()=>{
	const rows=[];for(const [route,pin] of Object.entries(zendOwnerStockControls))
{
		const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-"+route+".json.gz",import.meta.url));rows.push(unpackZendOwnerStock(b,pin));
}
	const h={
		run: 49092726266
		, job: 151012691831
		, attempt: 1
		, verifier: "a6b5d248d71534a4cee457434256fd92533b1dc2"
		, upload: 16668018406
		, bytes: 29725336
		, digest: "sha256:d799f81861ce4cc8871f304ad35ed49c223102d1ecf9e12ca8680afd7198a359"
		, log: "ebd6f7b59c0cdc9fb3adbf2a7ebd671eb0e8b99d85578de32155fdda3d62f533"};
	await assert.rejects(qualifyStockZendOwnerDeliveries({},rows.slice(1),h,new Set()),assert.AssertionError);
	await assert.rejects(qualifyStockZendOwnerDeliveries({},rows,h,new Set()),assert.AssertionError);
	await assert.rejects(qualifyStockZendOwnerDeliveries({},rows,{...h,job: 150995630929},new Set()),assert.AssertionError);
});

test("collections runtime filename alone reproduces all four ownership digests rejected in job 150995630929",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-ordinary-full.json.gz",import.meta.url));
	const {callers: c,record}=unpackZendOwnerStock(raw,zendOwnerStockControls["ordinary-full"]),x=c.crossRuntime;
	const original="liblean_bridge_php_wasm_copied_488de83b725bba40a9b4.so",collections="liblean_bridge_php_wasm_copied_9912a1151650d70bccc1.so";
	const s=JSON.parse(JSON.stringify(record.app.stages.installed),(_k,v)=>v===original?collections:v);
	const browser=(b,rows)=>({observations: b.observations.map((observation,i)=>{const ref={...observation,executions: rows[i]};delete ref.count;return ref;})});
	const calls=zendOwnerCalls({...c,executions: s.node,browser: browser(c.browser,s.browser),crossRuntime: {...x,executions: s.peerNode,browser: browser(x.browser,s.peerBrowser)}},"full");
	assert.deepEqual(calls,{...record.row.calls
		, primaryNode: "92c246aa80cc38033099213af3fd3b49812b94b8801380bfa766ddc6f9fa4b2f"
		, primaryBrowser: "56658b9aa698fac19ed4f93db09f3e81b4423de09b866cf10d616cc1a3f957ea"
		, peerNode: "7b9560bc338a3ab72e406110eaaa486d4d0c242a7ea1821ff7297154fa841582"
		, peerBrowser: "ec753759ab86c1fe3bc5e6ad02ee12f009728a33ccea5b7b533e0f13c65da521"});
	assert.notDeepEqual(calls,record.row.calls);
});

test("PHP-Wasm ownership comparison binds proof and shape sites to the installed primary and peer packages",async()=>{
	const load=async suffix=>JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-php-wasm"+suffix+".json",import.meta.url)));
	const prior={accepted: await load(""),shapes: await load("-shapes"),proof: await load("-proof")},builds=await zendOwnerBuildControl();
	const check=(v,b=builds)=>compareZendOwnerSites(prior,v,b.rows);
	check(prior);
	for(const edit of [
		v=>v.shapes.rows[0].peerReceipt=v.shapes.rows[0].receipt
		, v=>v.proof.rows[0].npm=v.proof.rows[0].composer
		, v=>v.shapes.rows[0].checks--
		, v=>v.proof.rows[0].erased="quota"
		, v=>v.accepted.producer.routes[0].checks.node.pop()
		, v=>v.proof.rows.pop()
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
	for(const [manager,field] of [["npm","integrity"],["npm","files"],["composer","shasum"]])
{
		const changed=structuredClone(a);
		for(const kind of ["primary","pair"])
{
			const m=changed.installs[kind][manager],name=Object.keys(a.installs.primary[manager].direct)[0];
			m.packages[name][field]=m.packages[name][field].replace(/.$/u,"!");
}
		assert.throws(()=>matchZendOwnerPackageLocks(changed,locks));
}
	assert.deepEqual([s.node.length,s.browser.flat().length,s.peerNode.length,s.peerBrowser.flat().length],[8,8,32,32]);
	for(const edit of [
		x=>delete x.installs.pair.npm.packages["@lean-bridge-test/owned-checked-record-peer"]
		, x=>x.installs.primary.npm.direct["php-wasm"]="0.1.0"
		, x=>x.installs.pair.composer.packages["brick/math"].shasum="a".repeat(40)
		, x=>x.stages.installed.node[0].requestRecovery=false
		, x=>x.stages.installed.peerNode[0].first.observed.rejections--
		, x=>x.stages.installed.peerBrowser[0].pop()
		, x=>x.stages.installed.browser[0][0].requests=[]
	]){
		const bad=structuredClone(r);edit(bad.record.app);
		bad.record.app.stages.relocated=sha256(canonicalJson(bad.record.app.stages.installed));assert.throws(()=>check(bad));
	}
	const stale=structuredClone(r);stale.record.app.stages.relocated="f".repeat(64);assert.throws(()=>check(stale));
});

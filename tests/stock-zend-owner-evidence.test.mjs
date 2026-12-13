import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendOwnerBuildControl} from "../scripts/lib/repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp} from "../scripts/lib/stock-zend-owner-evidence.mjs";
import {compareZendOwnerSites} from "../scripts/lib/zend-owner-sites.mjs";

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

for(const [route,pin] of Object.entries({"ordinary-full":"b82976009e24930edcc79f446456a62243cecbe68ff5539201a435e39d84deda","ordinary-result-only":"24802ff7341059db0f2517f26bb798b019a5b56b10efb9721c5bad2a6a71eba8"}))
test(route+": primary and paired PHP-Wasm installs preserve all 80 Node and Chromium calls after moving",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-"+route+".json.gz",import.meta.url));
	assert.equal(sha256(raw),pin);
	const bytes=gunzipSync(raw,{maxOutputLength:8<<20}),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));
	const old=await zendOwnerBuildControl(),check=value=>checkHistoricalZendOwnerApp(value,old);check(r);
	const a=r.record.app;assert.equal(a.route,route);const s=a.stages.installed;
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

import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendOwnerBuildControl} from "../scripts/lib/repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp} from "../scripts/lib/stock-zend-owner-evidence.mjs";

test("a primary PHP-Wasm app and a paired install preserve all 80 Node and Chromium calls after moving",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-owner-stock-ordinary-full.json.gz",import.meta.url));
	assert.equal(sha256(raw),"b82976009e24930edcc79f446456a62243cecbe68ff5539201a435e39d84deda");
	const bytes=gunzipSync(raw,{maxOutputLength:8<<20}),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));
	const old=await zendOwnerBuildControl(),check=value=>checkHistoricalZendOwnerApp(value,old);check(r);
	const a=r.record.app;assert.equal(a.route,"ordinary-full");const s=a.stages.installed;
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

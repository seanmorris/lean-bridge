/** @file Requalify all real standalone Gauge compilers and stock controls without substituting copied values or an external interpreter. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockGaugeCompilerPackets,stockGaugeEvidenceInputs,checkStockGaugeCompiler} from "../scripts/lib/stock-zend-gauge-evidence.mjs";
import {checkZendGaugeBuild} from "../scripts/lib/repaired-zend-gauge-build.mjs";
import {checkStockGaugeInstallation} from "../scripts/lib/stock-zend-gauge-results.mjs";
import {zendGaugeAuthors} from "../scripts/lib/candidate-zend-gauge-inputs.mjs";
const packet=stockGaugeCompilerPackets(),inputs=stockGaugeEvidenceInputs(),hash=v=>sha256(canonicalJson(v));
test("both complete compiler generations preserve all three real authors and twelve genuine disjoint repaired roots",async()=>{
	const roots=new Set();for(const mode of ["control","repair"])for(const route of zendGaugeAuthors)await checkStockGaugeCompiler(packet[mode].records[route],mode,route,inputs,roots);assert.equal(roots.size,12);for(const route of zendGaugeAuthors)
	{assert.deepEqual(packet.repair.records[route].release,packet.control.records[route].release);assert.deepEqual(packet.repair.records[route].builds[0].data.documents,packet.control.records[route].original.cold[0].documents);}
});
for(const route of zendGaugeAuthors)
{
	const original=packet.repair.records[route].builds[0];for(const [name,edit]of Object.entries({
		"enabled caches": v=>v.capture.cache.policy="use"
		, "another actual dependency snapshot": v=>v.capture.snapshot="0".repeat(64)
		, "a native instead of wasm32 target": v=>v.capture.targets=["php-native"]
		, "a narrowed actual public model": v=>v.data.documents.api.declarations.pop()
		, "a substituted host identity policy": v=>v.data.documents.hostImports.types[0].host.identity="strong-canonical"
		, "a replaced native core payload": v=>v.data.inventory.component["internal/component.wasm"].sha256="0".repeat(64)
		, "a replaced native broker payload": v=>v.data.inventory.component["internal/host-domain.wasm"].sha256="0".repeat(64)
		, "lost genuine compiler headers": v=>delete v.data.documents.build.inputs["include/lean/lean.h"]
		, "changed compiler metadata archive bytes": v=>v.data.inventory.component["metadata/compiler.json"].sha256="0".repeat(64)
		, "a missing Composer API archive": v=>v.data.receipt.packages=v.data.receipt.packages.filter(p=>p.role!=="api")
		, "another runtime package": v=>v.data.packages.runtime.version="0.0.0-abi2."+"0".repeat(64)
	}))test(route+" repaired capture rejects "+name,async()=>{const v=structuredClone(original);edit(v);await assert.rejects(checkZendGaugeBuild(v.capture,v.data,inputs,new Set()));});
	for(const name of ["author","output"])test(route+" rejects reuse of an actual "+name+" root",async()=>assert.rejects(checkZendGaugeBuild(original.capture,original.data,inputs,new Set([original.capture[name]]))));
	test(route+" original evidence has both real handoffs but no invented old compiler return or invocation capture",()=>{
		const row=packet.control.records[route];assert.equal(row.original.cold.length,2);assert.equal(row.builds,undefined);for(const c of row.original.cold)for(const key of ["capture","returned","cache","manifest"])assert.equal(c[key],undefined);
	});
}
for(const [author,pin]of [["ordinary","0ef2e41dccb64fcef009017f11e47441cad971f42c9cc703f4da492d0b4d08ad"],["reviewed","0764c1aa688353dee836bab3a43c0b2662cb84a2473e035fbcadb8912ad0863d"]])
{
	const raw=readFileSync(new URL("./fixtures/repaired-zend-gauge/stock-controls/"+author+"-control.json",import.meta.url)),r=JSON.parse(raw),row=packet.control.records[author],peer=packet.control.records.peer;test(author+" genuine stock control passes both actual components in four contexts at both placements",()=>{
		assert.equal(sha256(raw),pin);assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.compiler,hash(row));assert.equal(r.peerCompiler,hash(peer));checkStockGaugeInstallation(r.stock,row,peer);
	});for(const [name,edit]of Object.entries({
		"manual Lean runtime wiring": v=>v.npm.direct["@lean-bridge/runtime"]=row.release.coordinates.runtime.version
		, "an external or different interpreter": v=>v.npm.packages["php-wasm"].files="0".repeat(64)
		, "a missing actual peer": v=>delete v.npm.packages["@example/php-sidekick"]
		, "a missing Composer peer": v=>delete v.composer.packages["example/php-sidekick"]
		, "lost physical relocation": v=>v.relocated="0".repeat(64)
		, "failed PHP despite successful-looking stdout": v=>v.placements.installed.runs[0].stderr="PHP error"
		, "a missing public browser context": v=>v.placements.installed.runs.pop()
		, "ignored browser diagnostics": v=>v.placements.relocated.browser[0].diagnostics.push("pageerror: ignored")
		, "lost peer wasm requests": v=>v.placements.installed.browser[0].requests=v.placements.installed.browser[0].requests.filter(r=>r.path!=="node_modules/@example/php-sidekick/internal/component.wasm")
		, "a rewritten original public program": v=>v.programs["consumer.php"]="0".repeat(64)
		, "self-consistent extra installed adapters": v=>{v.files["adapter.mjs"]={bytes: 1,sha256: sha256("x")};for(const p of Object.values(v.placements))p.deployment=hash(v.files);v.relocated=hash(v.placements.relocated);}
	}))test(author+" stock control rejects "+name,()=>{const v=structuredClone(r.stock);edit(v);assert.throws(()=>checkStockGaugeInstallation(v,row,peer));});
}

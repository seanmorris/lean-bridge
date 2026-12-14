/** @file Check complete actual callback compiler packets, their snapshots, independent reviews, and the retained real stock controls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalCallbackReferences,callbackRoutes,callbackSuites} from "../scripts/lib/stock-zend-callback-origin.mjs";
import {callbackCompilerPacket,callbackCompilerPins,callbackEvidenceInputs,checkCallbackCompilerRow} from "../scripts/lib/stock-zend-callback-evidence.mjs";
import {checkZendCallbackBuild} from "../scripts/lib/repaired-zend-callback-build.mjs";
import {checkStockZendInstallationResult} from "../scripts/lib/stock-zend-signature-results.mjs";
const packet=callbackCompilerPacket(),pins=callbackCompilerPins(),history=originalCallbackReferences();
test("all eight full compiler author records requalify with sixteen distinct actual private roots and no installed credit",()=>{
	const roots=new Set();for(const suite of callbackSuites)
	{
		const inputs=callbackEvidenceInputs(suite,packet.control.records[suite]);for(const mode of ["control","repair"])for(const route of callbackRoutes)checkCallbackCompilerRow(suite,route,packet[mode].records[suite][route],mode,inputs,history.suites[suite].routes[route],roots);
	}assert.equal(roots.size,16);for(const mode of ["control","repair"])assert.equal(sha256(canonicalJson(packet[mode])),pins.provenance[mode].stage);
});
for(const suite of callbackSuites)
{
	const inputs=callbackEvidenceInputs(suite,packet.control.records[suite]);for(const route of callbackRoutes)
	{
		const original=packet.repair.records[suite][route].builds[0];for(const [name,edit]of Object.entries({
			"enabled cache": v=>v.capture.cache.policy="read-write"
			, "missing forwarded snapshot": v=>v.capture.snapshot="0".repeat(64)
			, "different actual configuration": v=>v.data.configuration.modules.push("Unselected")
			, "wrong target": v=>v.capture.targets=["php"]
			, "different actual metadata": v=>v.data.metadata.schemaVersion=999
			, "wrong native library": v=>v.data.inventory.files[v.data.component.library].sha256="0".repeat(64)
			, "wrong runtime": v=>v.data.runtime.pointerBits=64
			, "another binding model": v=>v.data.model.pointerBits=64
			, "unrelated archive": v=>v.data.receipt.packages[0].artifacts[0].sha256="0".repeat(64)
			, "missing API package": v=>v.data.receipt.packages=v.data.receipt.packages.filter(p=>p.role!=="api")
		}))test(suite+" "+route+" rejects "+name,()=>{const v=structuredClone(original);edit(v);assert.throws(()=>checkZendCallbackBuild(v.capture,v.data,inputs,new Set()));});
		test(suite+" "+route+" rejects reusing either actual compiler root",()=>{
			const first=structuredClone(original);checkZendCallbackBuild(first.capture,first.data,inputs,new Set());for(const key of ["author","output"])assert.throws(()=>checkZendCallbackBuild(first.capture,first.data,inputs,new Set([first.capture[key]])));
		});
	}
}
for(const [file,digest]of Object.entries({"fin-ordinary-control": "a5240026112b58b56241b00a09f3bf8c3ba39f9569e7f6a20a7459e844b31df7","fin-reviewed-control": "1baa519a9c300c708aaddad523d62a76ada20e9e42ca0da8b705cdf90b8b6d45","subtype-ordinary-control": "ddab39cb944a82b96d04359fe4389b61e24bc3eccd14cfd7538bf0bedecaf495"}))
{
	const raw=readFileSync(new URL("./fixtures/repaired-zend-callbacks/stock-controls/"+file+".json",import.meta.url)),r=JSON.parse(raw),row=packet.control.records[r.suite][r.route],specimen={release: row.trials.first.release,expectations: row.expectations};test(file+" remains a real completed local control, not a new repaired or hosted run",()=>{assert.equal(sha256(raw),digest);assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.stage,pins.provenance.control.stage);checkStockZendInstallationResult("callback-"+r.suite,r.stock,row.packages.zend,specimen);});for(const [name,edit]of Object.entries({
		"manually wired runtime": v=>v.npm.direct[row.packages.zend.coordinates.runtime.name]="1.0.0"
		, "missing context": v=>v.installed.boundary.executions.pop()
		, "wrong relocated result": v=>v.relocated="0".repeat(64)
		, "different public program": v=>v.installed.original.program=v.installed.boundary.program
		, "skipped load phases": v=>v.installed.original.phases="0".repeat(64)
	}))test(file+" rejects "+name,()=>{const v=structuredClone(r.stock);edit(v);assert.throws(()=>checkStockZendInstallationResult("callback-"+r.suite,v,row.packages.zend,specimen));});
}
test("the bounded continuation installs only five remaining authors and never builds Lean or native code",()=>{
	const source=readFileSync(new URL("../.github/workflows/stock-zend-callbacks.yml",import.meta.url),"utf8");assert.ok(source.includes("Finish five source-free callback author installations"));assert.ok(source.includes("retain-stock-zend-callback-controls.mjs"));assert.equal((source.match(/run-stock-zend-callbacks\.mjs/gu)??[]).length,3);assert.ok(source.includes("stage-zend-callbacks.mjs --control"));assert.ok(source.includes("stage-zend-callbacks.mjs --repair"));assert.ok(source.includes("if: ${{ always() }}"));assert.match(source,/^\s+\/\.github\/workflows\/stock-zend-callbacks\.yml$/mu);assert.ok(source.includes('tee "$RUNNER_TEMP/stock-callbacks/compiler-tests.tap"'));assert.doesNotMatch(source,/bootstrap-(?:toolchains|php-wasm)|build-lean-runtime|buildCanonicalProject/u);
});

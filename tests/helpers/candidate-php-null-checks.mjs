/** @file Reject swapped lexical modes and loading arrangements before granting nullable PHP credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPhpNullCells} from "../../scripts/lib/candidate-php-null-cells.mjs";
import {checkPhpNullSources} from "../../scripts/lib/candidate-php-null-replay.mjs";
import {wasmInstallObservations} from "../../scripts/lib/candidate-php-wasm-installed.mjs";
import {phpHostNullNativeConsumer,phpHostNullWasmConsumer} from "./php-host-null-fixture.mjs";
import {phpWasmIsolationFlags} from "./type-corpus-php-wasm-evidence.mjs";

test("independently replayed PHP host-null uploads qualify 20 distinct positions, never more",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),exact=new Map();
	assert.equal(addPhpNullCells(exact,ledger,read),20);assert.equal(exact.size,20);
	assert.throws(()=>addPhpNullCells(exact,ledger,read));assert.equal(exact.size,20);
	for(const change of [
		row=>{row.sources.strict=row.sources.weak;}
		, row=>{row.packages.find(p=>p.role==="component").requires=[];}
		, row=>{row.requests.embedded=row.requests.composer;}
		, row=>{row.checks=215;}
		, row=>{row.libraries={};}
	]) {
		const bad=JSON.parse(read("php-host-null-wasm"));change(bad.rows[1]);const raw=Buffer.from(canonicalJson(bad));
		const pins=structuredClone(ledger);pins.phpHostNull["php-wasm"].sha256=sha256(raw);
		const untouched=new Map();assert.throws(()=>addPhpNullCells(untouched,pins,name=>name==="php-host-null-wasm"?raw:read(name)));
		assert.equal(untouched.size,0,"Do not publish a partial PHP matrix on invalid evidence");
	}
});

test("PHP release receipts cannot substitute a weak caller for a strict one or change its author route",()=>{
	for(const emit of [phpHostNullNativeConsumer,phpHostNullWasmConsumer]) for(const route of ["ordinary-source","reviewed-ir"])
	{
		const consumerSources={},deployment={};
		for(const mode of ["weak","strict"])
		{const b=Buffer.from(emit(mode,route));consumerSources[mode]=sha256(b);deployment[mode+".php"]={bytes: b.length,sha256: sha256(b)};}
		const evidence={consumerSources,deployment};checkPhpNullSources(evidence,emit,route);
		assert.throws(()=>checkPhpNullSources(evidence,emit,route==="ordinary-source"?"reviewed-ir":"ordinary-source"));
		assert.throws(()=>checkPhpNullSources({...evidence,consumerSources: {...consumerSources,strict: consumerSources.weak}},emit,route));
		assert.throws(()=>checkPhpNullSources({...evidence,deployment: {...deployment,"weak.php": {...deployment["weak.php"],bytes: 0}}},emit,route));
	}
});

test("wasm32 nullable observations distinguish 12 actual realm, loading and caller selections",()=>{
	const id={bytes: 4,sha256: "a".repeat(64)},rt={bytes: 8,sha256: "b".repeat(64)},libs={"a.so": id,"b.so": rt};
	const set={archives: [],files: {},composerSettings: {name: "host-null-demo/wasm"}},deployment={"bundled/assets/a.so": id,"bundled/assets/b.so": rt};
	const path="ordinary-source",executions=[];
	for(const [realm,arrangement] of [["node","embedded"],["node","composer"],["chromium","bundled"]]) for(const loading of ["startup","lazy"]) for(const mode of ["weak","strict"])
	{
		const phases=["ready","autoload","invalid","complete"].map(stage=>({stage,libraries: loading==="lazy" && stage!=="complete"?[]:Object.keys(libs)}));
		const observation={positions: ["parameter","result","field","callback-parameter","callback-result"],wordBits: 32,checks: 214,rejections: 30,nestedOptionDistinct: true,profile: "php-wasm",path,callerMode: mode,api: "/vendor/host-null-demo/wasm/src/Api.php"};
		executions.push({realm,arrangement,loading,mode,phases,observation});
	}
	const row={path,sourceRemovedBeforeInstallation: true,handoffRemovedBeforeExecution: true,phpWasm: {...Object.fromEntries(phpWasmIsolationFlags.map(f=>[f,true])),browserVersion: "1.2.3.4",packageSet: set,deployment,executions}};
	const check=r=>wasmInstallObservations("php-wasm-host-null",r,set,libs);assert.equal(check(row).checks,214);
	for(const mutate of [
		e=>e.pop()
		, e=>{e[3]=e[2];}
		, e=>{e[2].phases[0].libraries=Object.keys(libs);}
		, e=>{e[0].observation.wordBits=64;}
		, e=>{e[0].observation.nestedOptionDistinct=false;}
		, e=>{e[0].observation.rejections=0;}
	]) {
		const r=structuredClone(row);mutate(r.phpWasm.executions);assert.throws(()=>check(r));
	}
});

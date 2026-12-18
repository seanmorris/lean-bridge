/** @file Check every real original standalone Gauge model before dispatch, preserving source, schema, peer and uncached compiler boundaries. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostPublicHash} from "../src/analyze/host-records.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {zendGaugeHistory,zendGaugeAuthors} from "../scripts/lib/candidate-zend-gauge-inputs.mjs";
import {zendGaugeInputPins,checkZendGaugeModel,zendGaugeReturnedPackages} from "../scripts/lib/repaired-zend-gauge-build.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url)),raw=read("docs/evidence/package-repair-f3376a0/zend-gauge-original-model-audit.json"),audit=JSON.parse(raw),pin=zendGaugeInputPins(),history=zendGaugeHistory(),reviewRaw=read("tests/fixtures/candidate-zend-gauge/workshop.binding-ir.json"),review=JSON.parse(reviewRaw),load=p=>import(new URL("../"+p,import.meta.url)),inputs={review,reviewRaw,load};
const configuration=route=>pin.authors[route].config;
test("actual original/repaired SDK inspections retain identical complete source, configuration and dependency captures",()=>{
	const raw=read("tests/fixtures/repaired-zend-gauge/control-inputs.json"),original=JSON.parse(raw);assert.equal(sha256(raw),"1c1da86bed4b1fe4b6ffc37bea6981ef6516b7d07a91b89d23cdd6b0dcf8eac0");assert.equal(raw.toString(),canonicalJson(original));assert.deepEqual(original.sources,pin.sources);assert.deepEqual(original.authors,pin.authors);assert.equal(Object.keys(pin.sources).length,20);assert.notEqual(original.codeTree,pin.codeTree);for(const route of zendGaugeAuthors)assert.equal(sha256(canonicalJson(configuration(route))),pin.authors[route].configuration);
});
test("six actual original complete compiler models passed before any repaired build was dispatched",async()=>{
	assert.equal(sha256(raw),"e63075b1549b79c0733592b9ed59ee08b9f65238841a300f8560de6ef51d29a6");assert.equal(raw.toString(),canonicalJson(audit));assert.equal(audit.scope,"original-full-standalone-gauge-model-preaudit-not-installed-credit");assert.equal(audit.rows.length,6);assert.equal(new Set(audit.rows.map(r=>r.route+"/"+r.pass)).size,6);for(const row of audit.rows)
	{
		assert.deepEqual(await checkZendGaugeModel(row.documents,row.route,configuration(row.route),inputs),row.contract);assert.deepEqual([row.receipt,row.contract.binding,row.contract.identity,row.contract.site],[history.independent.rows[row.route].receipt,history.independent.rows[row.route].binding,history.independent.rows[row.route].identity,history.independent.rows[row.route].site]);
	}
});
test("standalone records use the actual schema-four public hash while the independent peer retains schema three",()=>{
	for(const row of audit.rows)
	{
		assert.equal(row.documents.api.schemaVersion,row.route==="peer"?3:4);assert.equal(hostPublicHash(row.documents.api),row.contract.binding);if(row.route!=="peer")assert.throws(()=>hashBindingIr(row.documents.api),{code: "consumer-upgrade-required"});assert.equal(row.documents.evidence.selection.exports.length,row.route==="peer"?11:16);
	}
});
test("unit package-order control distinguishes the real packager ordering from normalized dependency and package ordering",()=>{
	const runtime={role: "runtime",ecosystem: "npm",name: "@lean-bridge/runtime",version: "0.0.0-unit",requires: []},ref=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version}),component={role: "component",ecosystem: "npm",name: "@example/php-workshop",version: "1.0.0",requires: [ref(runtime)]},api={role: "api",ecosystem: "composer",name: "example/php-workshop",version: "1.0.0",requires: [ref(component),ref(runtime)]},child={packages: [api,component,runtime]};assert.deepEqual(zendGaugeReturnedPackages(child),[runtime,component,{...api,requires: [ref(runtime),ref(component)]}]);for(const edit of [v=>v.packages.reverse(),v=>v.packages.pop(),v=>v.packages.push(v.packages[0]),v=>v.packages[0].requires.pop(),v=>v.packages[1].requires=[],v=>v.packages[2].requires=[ref(component)]])
	{const v=structuredClone(child);edit(v);assert.throws(()=>zendGaugeReturnedPackages(v));}
});
for(const route of zendGaugeAuthors)
{
	const original=audit.rows.find(r=>r.route===route).documents;for(const [name,edit]of Object.entries({
		"a narrowed public API": v=>v.api.declarations.pop()
		, "an incomplete actual compiler selection": v=>v.evidence.selection.exports.pop()
		, "a foreign source tree": v=>v.evidence.sourceTreeSha256="0".repeat(64)
		, "a wrong actual dependency snapshot": v=>v.evidence.lake.snapshotSha256="0".repeat(64)
		, "a different source module": v=>v.evidence.lake.resolution.modules[0].source.sha256="0".repeat(64)
		, "a replacement host contract": v=>v.hostImports.types[0].host.identity="strong-canonical"
		, "an unrelated component identity": v=>v.api.component.id="other@1.0.0"
		, "copied-profile rather than standalone metadata": v=>delete v.evidence.selection.phpWasmSyncObjects
		, "a different native build identity": v=>v.build.componentIdentity="0".repeat(64)
		, "incomplete actual wasm target headers": v=>delete v.build.inputs["include/lean/lean.h"]
	}))test(route+" rejects "+name,async()=>{const v=structuredClone(original);edit(v);await assert.rejects(checkZendGaugeModel(v,route,configuration(route),inputs));});
}
test("the scoped producer preserves actual snapshots, public returns, all six handoffs and failure diagnostics",()=>{
	const source=read("scripts/run-repaired-zend-gauge-builds.mjs").toString(),workflow=read(".github/workflows/repaired-zend-gauge.yml").toString();for(const text of ['assert.equal(process.env.GITHUB_ACTIONS,"true"','lakeSnapshot: p.lakeSnapshot','cache: {policy: "off",directory: null}','await save(join(dir,"returned.json"),built)','await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"))','join(dir,"diagnostic-handoff")','assert.equal(roots.size,12)'])assert.ok(source.includes(text),text);assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('capture=await captureZendGaugeBuild'));assert.ok(workflow.includes("/docs/evidence/candidate-226b7fe8/zend-gauge.json"));assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,3);assert.ok(workflow.includes("CMAKE_BUILD_PARALLEL_LEVEL: '2'"));assert.doesNotMatch(workflow,/bootstrap-php-wasm-ci|36241aa79|php-wasm-3\.1\.68/u);
});

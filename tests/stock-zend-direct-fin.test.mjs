/** @file Check direct bounded integer mappings in the Zend extension. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedStockZendFin,readStockZendFinControl,stockZendFinKeys} from "../scripts/lib/stock-zend-direct-fin-keys.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
const history=JSON.parse(read("candidate-226b7fe8/zend-direct-fin.json")),raw=read("package-repair-f3376a0/zend-direct-fin-control.json");
test("the exact historical direct-Fin controls independently resolve all three roles and preserve every PHP mode after moving",()=>{
	assert.equal(sha256(raw),"27671dd7c3d1520cbc71ac9847fc719c9779c60449dd3c0af2b8dc01ff5d52c7");
	const r=readStockZendFinControl(history,raw);assert.throws(()=>stockZendFinKeys(history,r,new Set()));
	for(const record of Object.values(r.records))for(const which of ["original","boundary"])assert.equal(record.stock.installed[which].executions.length,12);
});
for(const [name,edit] of Object.entries({
	"wrong producer upload": r=>r.uploads["ordinary-source"].id=1
	, "missing second compiler pass": r=>r.records["reviewed-ir"].originals.pop()
	, "wrong boundary source": r=>{const s=r.records["ordinary-source"].stock.installed;s.boundary.program=s.original.program;}
	, "wrong bound result": r=>r.records["ordinary-source"].stock.installed.boundary.executions[0].observation.boundary="accepted out of range"
	, "wrong PHP word size": r=>r.records["ordinary-source"].stock.installed.original.executions[0].observation.word_bits=64
	, "missing browser mode": r=>r.records["ordinary-source"].stock.installed.original.executions.shift()
	, "missing library phases": r=>r.records["reviewed-ir"].stock.installed.boundary.phases="0".repeat(64)
	, "changed relocated results": r=>r.records["ordinary-source"].stock.relocated="0".repeat(64)
	, "manually selected runtime": r=>{const v=r.records["ordinary-source"];v.stock.npm.direct[v.packages.zend.coordinates.runtime.name]="1.0.0";}
	, "wrong Composer dependency": r=>r.records["reviewed-ir"].stock.composer.packages["brick/math"].shasum="0".repeat(40)
}))test("reject independent direct-Fin control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>readStockZendFinControl(history,Buffer.from(canonicalJson(r))));});
const current=read("package-repair-f3376a0/zend-direct-fin-installs.json");
test("both repaired public packages qualify exactly four direct PHP-Wasm Fin sites, not repeated realms or modes",()=>{
	const want=["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","result"].map(s=>"php-wasm/fin/"+r+"/"+s));
	assert.deepEqual(installedStockZendFin(Buffer.from(canonicalJson(history)),current,new Set()),want);
	assert.throws(()=>stockZendFinKeys(history,JSON.parse(current),new Set(want)));
	assert.throws(()=>installedStockZendFin(Buffer.from(canonicalJson(history)),Buffer.concat([current,Buffer.from("\n")]),new Set()));
});
for(const [name,edit] of Object.entries({
	"old producer": r=>r.product=JSON.parse(raw).product
	, "wrong hosted upload": r=>r.uploads["reviewed-ir"].id=1
	, "same author twice": r=>r.records["ordinary-source"].originals[1].capture.author=r.records["ordinary-source"].originals[0].capture.author
	, "enabled build cache": r=>r.records["ordinary-source"].originals[0].capture.cache.policy="read-write"
	, "wrong author snapshot": r=>r.records["reviewed-ir"].originals[0].capture.manifest.source.lakeSnapshotSha256="0".repeat(64)
	, "wrong package role": r=>r.records["ordinary-source"].originals[1].capture.manifest.packages[0].role="wrong-role"
	, "wrong boundary source": r=>r.records["reviewed-ir"].stock.installed.boundary.program="0".repeat(64)
	, "missing browser mode": r=>r.records["reviewed-ir"].stock.installed.original.executions.shift()
	, "wrong relocated observation": r=>r.records["ordinary-source"].stock.relocated="0".repeat(64)
	, "manually wired runtime": r=>{const v=r.records["reviewed-ir"];v.stock.npm.direct[v.packages.zend.coordinates.runtime.name]="1.0.0";}
}))test("reject repaired direct-Fin receipt with "+name,()=>{const r=JSON.parse(current);edit(r);assert.throws(()=>stockZendFinKeys(history,r,new Set()));});

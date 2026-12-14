import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readStockZendSignatureControl,stockZendSignatureKeys} from "../scripts/lib/stock-zend-signature-keys.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
const history=JSON.parse(read("candidate-226b7fe8/zend-defaults.json")),raw=read("package-repair-f3376a0/zend-signature-defaults-control.json");
test("the independent default-argument controls exercise exact npm/Composer packages in every loading mode without qualifying the repaired compiler",()=>{
	assert.equal(sha256(raw),"88a5fe0cfd88fe1d6b67bb7e29fc644ac8cb74f411caefe7189b8884d3e42f66");
	const r=readStockZendSignatureControl(history,raw);assert.throws(()=>stockZendSignatureKeys(history,r,new Set()));
	for(const v of Object.values(r.routes))for(const which of ["original","boundary"])assert.equal(v.stock.installed[which].executions.length,12);
});
for(const [name,edit] of Object.entries({
	"manually wired shared runtime":v=>v.stock.npm.direct[v.packages.zend.coordinates.runtime.name]=v.packages.zend.coordinates.runtime.version,
	"different npm component":v=>v.stock.npm.packages[v.packages.zend.coordinates.component.name].archive="0".repeat(64),
	"different PHP-Wasm engine":v=>v.stock.npm.packages["php-wasm"].archive="0".repeat(64),
	"different Composer ZIP":v=>v.stock.composer.packages[v.packages.zend.coordinates.api.name].shasum="0".repeat(40),
	"missing browser mode":v=>v.stock.installed.boundary.executions.pop(),
	"missing loading phases":v=>v.stock.installed.original.phases="0".repeat(64),
	"wrong program":v=>v.stock.installed.boundary.program=v.stock.installed.original.program,
	"wrong relocated results":v=>v.stock.relocated="0".repeat(64),
	"missing compiler build":v=>delete v.trials.second
}))test("reject stock PHP-Wasm signature control with "+name,()=>{const r=JSON.parse(raw);edit(r.routes["ordinary-source"]);assert.throws(()=>readStockZendSignatureControl(history,Buffer.from(canonicalJson(r))));});

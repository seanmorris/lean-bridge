/** @file Verify callable signatures through stock native PHP. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedStockZendSignatures,readStockZendSignatureControl,stockZendSignatureKeys,zendSignatureRepairedReceipts} from "../scripts/lib/stock-zend-signature-keys.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
const history=JSON.parse(read("candidate-226b7fe8/zend-defaults.json")),raw=read("package-repair-f3376a0/zend-signature-defaults-control.json");
test("the independent default-argument controls exercise exact npm/Composer packages in every loading mode without qualifying the repaired compiler",()=>{
	assert.equal(sha256(raw),"88a5fe0cfd88fe1d6b67bb7e29fc644ac8cb74f411caefe7189b8884d3e42f66");
	const r=readStockZendSignatureControl(history,raw);assert.throws(()=>stockZendSignatureKeys(history,r,new Set()));
	for(const v of Object.values(r.routes))for(const which of ["original","boundary"])assert.equal(v.stock.installed[which].executions.length,12);
});
for(const [name,edit] of Object.entries({
	"manually wired shared runtime": v=>v.stock.npm.direct[v.packages.zend.coordinates.runtime.name]=v.packages.zend.coordinates.runtime.version
	, "different npm component": v=>v.stock.npm.packages[v.packages.zend.coordinates.component.name].archive="0".repeat(64)
	, "different PHP-Wasm engine": v=>v.stock.npm.packages["php-wasm"].archive="0".repeat(64)
	, "different Composer ZIP": v=>v.stock.composer.packages[v.packages.zend.coordinates.api.name].shasum="0".repeat(40)
	, "missing browser mode": v=>v.stock.installed.boundary.executions.pop()
	, "missing loading phases": v=>v.stock.installed.original.phases="0".repeat(64)
	, "wrong program": v=>v.stock.installed.boundary.program=v.stock.installed.original.program
	, "wrong relocated results": v=>v.stock.relocated="0".repeat(64)
	, "missing compiler build": v=>delete v.trials.second
}))test("reject stock PHP-Wasm signature control with "+name,()=>{const r=JSON.parse(raw);edit(r.routes["ordinary-source"]);assert.throws(()=>readStockZendSignatureControl(history,Buffer.from(canonicalJson(r))));});
test("the repaired signature receipts qualify only separately installed signature sites",async()=>{
	const ids=await installedStockZendSignatures(p=>read("package-repair-f3376a0/"+p),new Set());
	assert.equal(ids.length,Object.keys(zendSignatureRepairedReceipts).reduce((n,s)=>n+(s==="specializations"?6:2),0));
	assert.equal(new Set(ids).size,ids.length);assert.ok(ids.every(k=>k.startsWith("php-wasm/")&&k.endsWith("/signature")));
	await assert.rejects(installedStockZendSignatures(p=>read("package-repair-f3376a0/"+p),new Set(ids)));
});
for(const suite of Object.keys(zendSignatureRepairedReceipts))
{
	const old=JSON.parse(read("candidate-226b7fe8/zend-"+suite+".json")),bytes=read("package-repair-f3376a0/zend-signature-"+suite+"-installs.json");
	for(const [name,edit] of Object.entries({
		"historical compiler": r=>r.product=history.candidate
		, "unrelated job": r=>r.hosted.job=1
		, "different upload": r=>r.uploads["reviewed-ir"].id=1
		, "reused author directory": r=>r.routes["ordinary-source"].trials.second.capture.author=r.routes["ordinary-source"].trials.first.capture.author
		, "enabled build cache": r=>r.routes["reviewed-ir"].trials.first.capture.cache.policy="read-write"
		, "different compiler configuration": r=>r.routes["reviewed-ir"].trials.second.capture.config="0".repeat(64)
		, "another package role": r=>r.routes["ordinary-source"].trials.first.capture.manifest.packages[0].role="not-a-package-role"
		, "missing browser mode": r=>r.routes["ordinary-source"].stock.installed.boundary.executions.shift()
		, "wrong relocated results": r=>r.routes["ordinary-source"].stock.relocated="0".repeat(64)
		, "manual runtime dependency": r=>{const p=r.routes["ordinary-source"];p.stock.npm.direct[p.packages.zend.coordinates.runtime.name]="1.0.0";}
	}))test("reject repaired "+suite+" signature with "+name,()=>{const r=JSON.parse(bytes);edit(r);assert.throws(()=>stockZendSignatureKeys(old,r,new Set()));});
}

/** @file Keep proof-erasure control evidence distinct from repaired exact-release acceptance. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPhpProofControl,phpProofCases} from "../scripts/lib/php-proof-keys.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/php-proof-control.json",import.meta.url));
test("both historical proof controls run named Composer and npm packages before and after relocation",()=>{
	assert.equal(sha256(raw),"6f1b7dd2b051a332b6e21fd2dc1e58eac15a2102905c399470dc7ea1184428c6");
	const r=checkPhpProofControl(JSON.parse(raw));assert.equal(raw.toString(),canonicalJson(r));
	for(const v of Object.values(r.records))for(const which of ["original","boundary"])assert.equal(v.installed.zend.stock.installed[which].executions.length,12);
	assert.throws(()=>phpProofCases(r,r,{},new Set()));
});
for(const [name,edit] of Object.entries({
	"an unrelated original job":r=>{r.provenance.hosted.job=1;},
	"a different source caller":r=>{r.sources["verifier:boundary.php"]="0".repeat(64);},
	"a public proof slot":r=>{r.records["ordinary-source"].native.model.exports[0].parameters.push({name:"_after"});},
	"a missing retained proof":r=>{r.records["reviewed-ir"].zend.model.exports[0].erasedProofs=[];},
	"the wrong ABI":r=>{r.records["reviewed-ir"].zend.model.pointerBits=64;},
	"a missing native strict run":r=>{delete r.records["ordinary-source"].installed.native.applications.boundary.call.observations.installed.strict;},
	"a failed recovery call":r=>{r.records["reviewed-ir"].installed.native.applications.boundary.call.observations.installed.weak.stdout="incomplete\n";},
	"a missing browser mode":r=>{r.records["ordinary-source"].installed.zend.stock.installed.original.executions.pop();},
	"a manually selected runtime":r=>{const z=r.records["ordinary-source"].installed.zend;z.stock.npm.direct[z.packages.coordinates.runtime.name]="1.0.0";},
	"a different interpreter":r=>{r.records["reviewed-ir"].installed.zend.stock.npm.packages["php-wasm"].archive="0".repeat(64);},
	"a changed relocated result":r=>{r.records["reviewed-ir"].installed.zend.stock.relocated="0".repeat(64);}
}))test("reject proof control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkPhpProofControl(r));});

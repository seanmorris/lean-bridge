/** @file Check bounded integer behavior in stock native PHP. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {installedStockNativePhpFin,stockNativePhpFinKeys} from "../scripts/lib/stock-native-php-direct-fin-keys.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
const old=read("candidate-226b7fe8/php-direct-fin.json"),raw=read("package-repair-f3376a0/php-direct-fin-installs.json"),history=JSON.parse(old);
test("the exact installed Composer ZIPs qualify four native PHP Fin cases, not the C sibling or repeated strictness modes",()=>{
	const ids=["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","result"].map(s=>"php-native/fin/"+r+"/"+s));
	assert.deepEqual(installedStockNativePhpFin(old,raw,new Set()),ids);
	assert.throws(()=>stockNativePhpFinKeys(history,JSON.parse(raw),new Set(ids)));
	assert.throws(()=>installedStockNativePhpFin(old,Buffer.concat([raw,Buffer.from("\n")]),new Set()));
});
for(const [name,edit] of Object.entries({
	"missing independent build": v=>v.originals.pop()
	, "reused compiler output": v=>v.originals[1].capture.output=v.originals[0].capture.output
	, "old compiler tree": v=>v.originals[0].capture.product=history.candidate
	, "enabled compiler cache": v=>v.originals[0].capture.cache.policy="read-write"
	, "C archive instead of Composer ZIP": v=>v.stock.original.call.observations.installed.weak.component=v.packages.c.archive
	, "missing strict relocated call": v=>delete v.stock.boundary.call.observations.relocated.strict
	, "different boundary caller": v=>v.stock.boundary.sources.weak=v.stock.original.sources.weak
	, "wrong resolved package": v=>v.stock.original.call.resolved["lean-bridge-fixtures/native-fin"]="2.0.0"
	, "different PHP executable": v=>v.stock.original.call.phpSha256="0".repeat(64)
	, "unrelated upload": (_v,r)=>r.uploads["ordinary-source"].id=1
	, "unrelated job": (_v,r)=>r.hosted.job=1
	, "old check output": v=>v.stock.boundary.call.observations.relocated.weak.stdout="php-fin-ok:2028\n"
}))test("reject native PHP Fin evidence with "+name,()=>{const r=JSON.parse(raw);edit(r.records["ordinary-source"],r);assert.throws(()=>stockNativePhpFinKeys(history,r,new Set()));});

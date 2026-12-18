/** @file A native PHP iterator signature needs exact archive installs, not one count per program or placement. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkPhpDialsControl,phpDialsCases,installedPhpDialsCases} from "../scripts/lib/php-dials-keys.mjs";
const control=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/php-dials-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/php-dials-installs.json",import.meta.url));
test("stock PHP controls independently execute original, shutdown and boundary callers before and after relocation",()=>{
	const r=checkPhpDialsControl(JSON.parse(control));assert.throws(()=>phpDialsCases(r,r,new Set()));
	assert.deepEqual(Object.keys(r.records),["ordinary-source","reviewed-ir"]);
});
test("two author routes qualify two PHP iterator signatures, not repeated effects, calls, builds or placements",()=>{
	const expected=["php-native/iterator/ordinary-source/signature","php-native/iterator/reviewed-ir/signature"];
	assert.deepEqual(installedPhpDialsCases(control,raw,new Set()),expected);assert.throws(()=>installedPhpDialsCases(control,control,new Set()));
	assert.throws(()=>installedPhpDialsCases(control,raw,new Set(expected)));assert.throws(()=>installedPhpDialsCases(Buffer.concat([control,Buffer.from("\n")]),raw,new Set()));
});
for(const [name,change] of Object.entries({
	"historical compiler credit": r=>{r.product=JSON.parse(control).product;}
	, "an unrelated producer": r=>{r.provenance.hosted.job=1;}
	, "a different original upload": r=>{r.provenance.uploads["reviewed-ir"].id=1;}
	, "a missing clean build": r=>{r.records["ordinary-source"].trials.pop();}
	, "a reused compiler root": r=>{const t=r.records["reviewed-ir"].trials;t[1].capture.author=t[0].capture.author;}
	, "an enabled cache": r=>{r.records["ordinary-source"].trials[1].capture.cache.policy="read-write";}
	, "an unpassed Lake snapshot": r=>{r.records["ordinary-source"].trials[1].capture.snapshot="0".repeat(64);}
	, "missing compiler-owned snapshot evidence": r=>{delete r.records["reviewed-ir"].trials[1].data.elaboration.lake;}
	, "a different executable review": r=>{r.records["reviewed-ir"].data.ir.declarations.pop();}
	, "a substituted archive": r=>{r.records["ordinary-source"].opened.package.artifacts[0].sha256="0".repeat(64);}
	, "a manually required dependency": r=>{r.records["ordinary-source"].stock.direct["brick/math"]="1.0.0";}
	, "a missing shutdown run": r=>{delete r.records["reviewed-ir"].stock.observations.installed.shutdown;}
	, "an unclosed compiled cursor": r=>{r.records["ordinary-source"].stock.observations.relocated.iterate.state="open";}
	, "an absent recovery result": r=>{r.records["ordinary-source"].stock.observations.installed.boundary.stdout="";}
	, "a stale relocated application": r=>{delete r.records["reviewed-ir"].stock.observations.relocated;}
	, "a missing loaded library": r=>{r.records["ordinary-source"].stock.observations.relocated.shutdown.libraries={};}
	, "a substituted loaded API": r=>{r.records["reviewed-ir"].stock.observations.installed.iterate.api="0".repeat(64);}
	, "another interpreter": r=>{r.records["reviewed-ir"].stock.php="8.2.0";}
}))test("reject native PHP iterator receipt with "+name,()=>{const r=JSON.parse(raw);change(r);assert.throws(()=>phpDialsCases(JSON.parse(control),r,new Set()));});
for(const [name,change] of Object.entries({
	"unrelated historical evidence": r=>{r.provenance.hosted.run=1;}
	, "a changed historical caller": r=>{r.sources["verifier:observations.php"]="0".repeat(64);}
	, "an absent installed phase": r=>{delete r.records["ordinary-source"].stock.observations.installed;}
	, "a changed historical ABI": r=>{r.records["reviewed-ir"].data.ir.schemaVersion=4;}
	, "a changed shutdown finalizer": r=>{r.records["reviewed-ir"].stock.observations.relocated.shutdown.state="open";}
}))test("reject PHP iterator control with "+name,()=>{const r=JSON.parse(control);change(r);assert.throws(()=>checkPhpDialsControl(r));});

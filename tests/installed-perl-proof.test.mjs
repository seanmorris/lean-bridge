/** @file Preserve actual CPAN proof controls without confusing repeated ABI/mode observations with matrix sites. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlProofControl,perlProofCases,installedPerlProofCases} from "../scripts/lib/perl-proof-keys.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-proof-control.json",import.meta.url));
test("proof controls independently install the named CPAN component on every ABI and both forced XS modes",()=>{
	assert.equal(sha256(raw),"65d0165b88afde9c6befab2860ee28118eec7fa19f50afb1fd1ddb50a794f4d0");
	const r=checkPerlProofControl(JSON.parse(raw));assert.equal(raw.toString(),canonicalJson(r));
	for(const v of Object.values(r.records))
{assert.equal(v.stock.executions.length,4);assert.equal(v.stock.client.installs.length,8);}
	assert.throws(()=>perlProofCases(r,r,new Set()));
});
for(const [name,edit] of Object.entries({
	"an unrelated original job": r=>{r.provenance.hosted.job.id=1;}
	, "missing ABI": r=>{r.records["ordinary-source"].stock.executions.pop();}
	, "repeated ABI": r=>{const s=r.records["ordinary-source"].stock;s.executions[1]=s.executions[0];}
	, "missing XS fallback": r=>{r.records["reviewed-ir"].stock.executions[0].client.installs.pop();}
	, "wrong threading identity": r=>{r.records["reviewed-ir"].stock.executions[0].client.installs[0].interpreter.identity.useithreads=null;}
	, "missing dependency resolution": r=>{r.records["ordinary-source"].stock.executions[2].resolutions=[];}
	, "a wrong archive": r=>{r.records["ordinary-source"].stock.entries[0].artifacts[0].sha256="0".repeat(64);}
	, "a changed public proof signature": r=>{r.records["reviewed-ir"].opened.surface.arity=3;}
	, "a public proof slot": r=>{r.records["ordinary-source"].model.exports[0].parameters.push({name: "_before"});}
	, "a substituted compiled model": r=>{r.records["reviewed-ir"].opened.component.manifest.files["model.json"]="0".repeat(64);}
	, "missing boundary rejection": r=>{r.records["ordinary-source"].stock.executions[1].client.installs[0].cold[1]="accepted bad value\n";}
	, "stale relocated output": r=>{r.records["reviewed-ir"].stock.executions[3].client.installs[1].relocated=[];}
	, "a false fallback operation": r=>{r.records["ordinary-source"].stock.executions[0].client.installs[1].traces.component.operation="prebuilt-xs";}
}))test("reject independent Perl proof control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkPerlProofControl(r));});
const current=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-proof-installs.json",import.meta.url));
test("the actual repaired proof archives qualify exactly four sites, not repeated ABIs, XS modes or relocations",()=>{
	const expected=["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","signature"].map(site=>["perl","proof",route,site].join("/")));
	assert.deepEqual(installedPerlProofCases(raw,current,new Set()),expected);
	assert.throws(()=>installedPerlProofCases(raw,current,new Set(expected)));assert.throws(()=>installedPerlProofCases(raw,raw,new Set()));
});
for(const [name,edit] of Object.entries({
	"historical compiler credit": r=>{r.product=JSON.parse(raw).product;}
	, "wrong producer job": r=>{r.provenance.hosted.job=1;}
	, "wrong original upload": r=>{r.provenance.uploads["reviewed-ir"].id=1;}
	, "missing independent build": r=>{r.records["ordinary-source"].trials.pop();}
	, "reused author root": r=>{const t=r.records["reviewed-ir"].trials;t[1].capture.author=t[0].capture.author;}
	, "enabled cache": r=>{r.records["ordinary-source"].trials[1].capture.cache.policy="read-write";}
	, "a fake Lake snapshot": r=>{r.records["ordinary-source"].trials[1].capture.snapshot="0".repeat(64);}
	, "missing compiled snapshot evidence": r=>{delete r.records["reviewed-ir"].trials[1].data.model.sourceIdentity.lakeDependencies;}
	, "a missing erased witness": r=>{r.records["ordinary-source"].trials[0].data.component.erasedProofs=1;}
	, "wrong producer threading": r=>{r.records["reviewed-ir"].group.tools["5.38.2-threaded"].identity.useithreads=null;}
	, "a substituted packaged model": r=>{r.records["ordinary-source"].opened.component.manifest.files["model.json"]="0".repeat(64);}
	, "a missing installed ABI": r=>{r.records["reviewed-ir"].stock.executions.pop();}
	, "false XS-only fallback": r=>{r.records["ordinary-source"].stock.executions[1].client.installs[1].traces.component.operation="prebuilt-xs";}
	, "wrong consumer image": r=>{r.records["ordinary-source"].stock.image="sha256:"+"0".repeat(64);}
	, "stale relocated result": r=>{r.records["reviewed-ir"].stock.executions[3].client.installs[1].relocated=[];}
}))test("reject repaired Perl proof receipt with "+name,()=>{const r=JSON.parse(current);edit(r);assert.throws(()=>perlProofCases(JSON.parse(raw),r,new Set()));});

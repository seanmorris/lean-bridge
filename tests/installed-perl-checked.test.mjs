/** @file Both original checked-callback APIs require authentic cold captures and every actual ABI/mode/placement, not smoke counts. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlCheckedControl,perlCheckedCases} from "../scripts/lib/perl-checked-evidence.mjs";
import {installedPerlCheckedCases} from "../scripts/lib/perl-checked-keys.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-checked-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-checked-installs.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("four Fin fields/arguments and six positive callback/export sites require all eight cold captures and sixty-four independent installs",()=>{
	const c=JSON.parse(original),r=JSON.parse(raw),expected=["fin","subtype"].flatMap(kind=>["ordinary-source","reviewed-ir"].flatMap(author=>(kind==="fin"?["callback-parameter","field"]:["callback-parameter","callback-result","result"]).map(site=>["perl",kind,author,site].join("/"))));assert.equal(original.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(perlCheckedCases(c,r,new Set()),expected);for(const occupied of [new Set(expected),new Set([expected[3]])])assert.throws(()=>perlCheckedCases(c,r,occupied));assert.throws(()=>perlCheckedCases(c,c,new Set()));assert.ok(!expected.includes("perl/fin/ordinary-source/callback-result"));assert.ok(!expected.includes("perl/subtype/reviewed-ir/parameter"));const captures=Object.values(r.records).flatMap(v=>v.captures);assert.equal(captures.length,8);assert.equal(new Set(captures.flatMap(c=>[c.author,c.output])).size,16);for(const evidence of [c,r])assert.equal(Object.values(evidence.records).flatMap(v=>v.stock.executions.flatMap(e=>e.client.installs)).length,32);
});
test("only complete canonical original and repaired raw receipts may enter the installed ledger",()=>{
	assert.equal(installedPerlCheckedCases(original,raw,new Set()).length,10);for(const [c,r] of [[raw,original],[original,original],[original,Buffer.concat([raw,Buffer.from("\n")])],[Buffer.concat([original,Buffer.from("\n")]),raw]])assert.throws(()=>installedPerlCheckedCases(c,r,new Set()));
});
const edits={
	"historical compiler credit": r=>{r.product=JSON.parse(original).product;}
	, "unrelated verifier": r=>{r.verifier="0".repeat(40);}
	, "wrong hosted job": r=>{r.provenance.hosted.job=1;}
	, "wrong original upload": r=>{r.provenance.uploads["fin-reviewed"].id=1;}
	, "missing build log": r=>{r.provenance.log="0".repeat(64);}
	, "wrong hosted comparison": r=>{r.provenance.comparison="0".repeat(64);}
	, "omitted author": r=>{delete r.records["subtype-reviewed"];}
	, "missing independent build": r=>{r.records["fin-ordinary"].captures.pop();}
	, "reused source root": r=>{r.records["fin-reviewed"].captures[0].author=r.records["fin-ordinary"].captures[0].author;}
	, "aliased source/output roots": r=>{const c=r.records["subtype-ordinary"].captures[1];c.output=c.author;}
	, "enabled compiler cache": r=>{r.records["fin-reviewed"].captures[1].cache.policy="read-write";}
	, "invented dependency snapshot": r=>{r.records["subtype-reviewed"].captures[0].lakeMode="manufactured";}
	, "wrong complete compiled data": r=>{r.records["fin-reviewed"].data="0".repeat(64);}
	, "wrong compiled model": r=>{r.records["subtype-ordinary"].captures[1].model="0".repeat(64);}
	, "wrong actual return manifest": r=>{r.records["fin-ordinary"].captures[0].manifest="0".repeat(64);}
	, "wrong independent review": r=>{r.records["subtype-reviewed"].captures[1].review="0".repeat(64);}
	, "wrong source inventory": r=>{r.sources.codeTree="0".repeat(64);}
	, "wrong packaged source identity": r=>{r.records["fin-reviewed"].opened.facts.tree="0".repeat(64);}
	, "missing archive member": r=>{delete r.records["subtype-ordinary"].opened.roles.component.files["Component.xs"];}
	, "wrong compiler ABI selection": r=>{r.records["fin-ordinary"].group.perls[0].identity.useithreads="";}
	, "missing compiler ABI": r=>{r.records["subtype-reviewed"].group.perls.pop();}
	, "missing stock ABI": r=>{r.records["fin-reviewed"].stock.executions.pop();}
	, "repeated stock ABI": r=>{const v=r.records["subtype-ordinary"].stock.executions;v[1]=v[0];}
	, "missing XS-only delivery": r=>{r.records["fin-ordinary"].stock.executions[1].client.installs.pop();}
	, "wrong interpreter bytes": r=>{r.records["subtype-reviewed"].stock.executions[0].client.installs[0].interpreter.executableSha256="0".repeat(64);}
	, "wrong interpreter threading": r=>{r.records["fin-reviewed"].stock.executions[2].client.installs[0].interpreter.identity.useithreads="";}
	, "manual runtime resolution": r=>{r.records["subtype-ordinary"].stock.executions[0].resolutions[0].requested.push("LeanBridge::Runtime");}
	, "wrong resolver tooling": r=>{r.records["fin-ordinary"].stock.executions[1].tools[0]="0".repeat(64);}
	, "missing original public calls": r=>{r.records["subtype-reviewed"].stock.executions[0].client.installs[0].cold[0].outcome.checks=0;}
	, "lost Fin refusal": r=>{r.records["fin-reviewed"].stock.executions[2].client.installs[1].relocated[1].outcome.rejected=0;}
	, "lost Subtype refusal": r=>{r.records["subtype-ordinary"].stock.executions[1].client.installs[0].cold[1].outcome.rejected=0;}
	, "missing relocation": r=>{r.records["fin-ordinary"].stock.executions[3].client.installs[1].relocated=[];}
	, "changed boundary caller": r=>{r.records["subtype-reviewed"].stock.callers.boundary="0".repeat(64);}
	, "missing in-process observer": r=>{r.records["fin-ordinary"].stock.executions[2].client.installs[1].observer="0".repeat(64);}
	, "false XS fallback operation": r=>{r.records["subtype-ordinary"].stock.executions[0].traces[1]["component-install"].operation="prebuilt-xs";}
	, "recompiled Lean payload": r=>{r.records["fin-reviewed"].stock.executions[2].traces[1]["runtime-trace"].nativePayloadUnchanged=false;}
	, "missing XS build command": r=>{r.records["subtype-reviewed"].stock.executions[1].traces[1]["component-install"].commands.pop();}
	, "wrong fallback source": r=>{r.records["fin-ordinary"].stock.executions[0].traces[1]["component-install"].sourceSha256="0".repeat(64);}
	, "wrong actual provider": r=>{r.records["subtype-reviewed"].stock.executions[1].client.installs[0].cold[0].loaded.native[0].sha256="0".repeat(64);}
	, "wrong loaded facade": r=>{const m=r.records["fin-reviewed"].stock.executions[3].client.installs[1].cold[0].loaded.modules; m["LeanBridge/ReviewedCallbacks.pm"].path="foreign.pm";}
	, "unrelated guest": r=>{r.records["subtype-ordinary"].stock.image="sha256:"+"0".repeat(64);}
	, "self-consistently added adapter": r=>{const e=r.records["fin-ordinary"].stock.executions[0],f=e.traces[0]["installed-files"];f["lib/perl5/manual-adapter.pm"]={bytes: 1,sha256: sha256("x")};e.client.installs[0].files=hash(f);}
	, "self-consistently forged empty file": r=>{const e=r.records["subtype-reviewed"].stock.executions[0],f=e.traces[0]["installed-files"],name=Object.keys(f).find(n=>n.endsWith("/lean_libuv.h"));assert.ok(name);assert.equal(f[name].bytes,0);f[name].sha256="0".repeat(64);e.client.installs[0].files=hash(f);}
};
for(const [name,edit] of Object.entries(edits))test("installed Perl checked acceptance refuses "+name,()=>{
	const r=JSON.parse(raw),before=hash(r);edit(r);assert.notEqual(hash(r),before,"mutation must actually change the evidence");assert.throws(()=>perlCheckedCases(JSON.parse(original),r,new Set()));
});
for(const [name,edit] of Object.entries({
	"unrelated original job": r=>{r.provenance.fin.hosted.job=1;}
	, "changed original full model": r=>{r.records["fin-reviewed"].data="0".repeat(64);}
	, "substituted original package": r=>{r.records["subtype-ordinary"].opened.roles.component.manifest.files["model.json"]="0".repeat(64);}
	, "missing original author": r=>{delete r.records["subtype-reviewed"];}
	, "missing original ABI": r=>{r.records["fin-ordinary"].stock.executions.pop();}
	, "missing original installed trace": r=>{delete r.records["subtype-reviewed"].stock.executions[1].traces[1]["runtime-trace"];}
}))test("original Perl checked controls refuse "+name,()=>{const c=JSON.parse(original),before=hash(c);edit(c);assert.notEqual(hash(c),before);assert.throws(()=>checkPerlCheckedControl(c));});

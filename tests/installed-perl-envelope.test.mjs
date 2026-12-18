/** @file Full source-specific Recursive data, actual cold captures and every independent stock install qualify two field cases only. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlEnvelopeControl,perlEnvelopeCases} from "../scripts/lib/perl-envelope-evidence.mjs";
import {installedPerlEnvelopeCases} from "../scripts/lib/perl-envelope-keys.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-envelope-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-envelope-installs.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("both full recursive Envelope authors qualify exactly two fields, not eighteen exports, result projections, ABIs or placements",()=>{
	const c=JSON.parse(original),r=JSON.parse(raw),expected=["ordinary-source","reviewed-ir"].map(route=>"perl/recursive/"+route+"/field");assert.equal(original.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(perlEnvelopeCases(c,r,new Set()),expected);for(const occupied of [new Set(expected),new Set([expected[1]])])assert.throws(()=>perlEnvelopeCases(c,r,occupied));assert.throws(()=>perlEnvelopeCases(c,c,new Set()));const captures=Object.values(r.records).flatMap(v=>v.captures);assert.equal(captures.length,4);assert.equal(new Set(captures.flatMap(v=>[v.author,v.output])).size,8);for(const receipt of [c,r])
	{
		assert.equal(Object.values(receipt.records).flatMap(v=>v.stock.executions.flatMap(e=>e.client.installs)).length,16);for(const row of Object.values(receipt.records))assert.equal(row.data.model.exports.length,18);
	}
});
test("noncanonical, historical, reversed or substituted raw receipts never enter the recursive field ledger",()=>{
	assert.equal(installedPerlEnvelopeCases(original,raw,new Set()).length,2);for(const [c,r] of [[raw,original],[original,original],[original,Buffer.concat([raw,Buffer.from("\n")])],[Buffer.concat([original,Buffer.from("\n")]),raw]])assert.throws(()=>installedPerlEnvelopeCases(c,r,new Set()));
});
const mutations={
	"historical product credit": r=>{r.product=JSON.parse(original).product;}
	, "unrelated verifier": r=>{r.verifier="0".repeat(40);}
	, "unrelated hosted job": r=>{r.provenance.hosted.job=1;}
	, "wrong upload": r=>{r.provenance.uploads["reviewed-ir"].id=1;}
	, "wrong ordered log": r=>{r.provenance.log="0".repeat(64);}
	, "forged build comparison": r=>{r.provenance.comparison="0".repeat(64);}
	, "missing independent author": r=>{delete r.records["reviewed-ir"];}
	, "missing cold build": r=>{r.records["ordinary-source"].captures.pop();}
	, "reused private source": r=>{r.records["reviewed-ir"].captures[0].author=r.records["ordinary-source"].captures[0].author;}
	, "source/output alias": r=>{const c=r.records["ordinary-source"].captures[1];c.output=c.author;}
	, "enabled build cache": r=>{r.records["reviewed-ir"].captures[0].cache.policy="read-write";}
	, "invented Lake snapshot": r=>{r.records["ordinary-source"].captures[1].lakeMode="manufactured";}
	, "changed full model": r=>{r.records["reviewed-ir"].data.model.exports.pop();}
	, "changed full native component": r=>{r.records["ordinary-source"].data.component.modelSha256="0".repeat(64);}
	, "changed actual manifest": r=>{r.records["reviewed-ir"].data.manifest.compilerAccess=true;}
	, "changed independent review": r=>{r.records["ordinary-source"].data.review.declarations.pop();}
	, "lost recursive field export": r=>{const e=r.records["ordinary-source"].data.model.exports.find(e=>e.name==="Recursive.envelope");assert.ok(e);e.name="Recursive.tree";}
	, "changed code inventory": r=>{r.sources.codeTree="0".repeat(64);}
	, "substituted packaged model": r=>{r.records["reviewed-ir"].opened.roles.component.manifest.files["model.json"]="0".repeat(64);}
	, "missing native archive member": r=>{const files=r.records["ordinary-source"].opened.roles.runtime.files,name=Object.keys(files).find(n=>n.endsWith("/libleanshared.so"));assert.ok(name);delete files[name];}
	, "missing compiler ABI": r=>{r.records["reviewed-ir"].group.perls.pop();}
	, "wrong compiler threading": r=>{r.records["ordinary-source"].captures[0].perls[0].identity.useithreads="";}
	, "missing stock ABI": r=>{r.records["reviewed-ir"].stock.executions.pop();}
	, "missing XS-only delivery": r=>{r.records["ordinary-source"].stock.executions[0].client.installs.pop();}
	, "foreign stock interpreter": r=>{r.records["reviewed-ir"].stock.executions[0].client.installs[0].interpreter.executableSha256="0".repeat(64);}
	, "manual runtime request": r=>{r.records["ordinary-source"].stock.executions[1].resolutions[0].requested.push("LeanBridge::Runtime");}
	, "missing relocation": r=>{r.records["reviewed-ir"].stock.executions[0].client.installs[1].relocated=[];}
	, "skipped original public program": r=>{const row=r.records["ordinary-source"].stock.executions[0].client.installs[0];row.cold[0].outcome={};row.relocated[0].outcome={};}
	, "lost public checks": r=>{const row=r.records["reviewed-ir"].stock.executions[2].client.installs[0];for(const phase of ["cold","relocated"])row[phase][0].outcome.checks=0;}
	, "lost recursive cycle rejection": r=>{const row=r.records["ordinary-source"].stock.executions[1].client.installs[1];for(const phase of ["cold","relocated"])row[phase][1].outcome.cycle="accepted";}
	, "lost original setup": r=>{r.records["ordinary-source"].stock.executions[0].client.installs[0].setup="0".repeat(64);}
	, "foreign boundary provider": r=>{const row=r.records["reviewed-ir"].stock.executions[0].client.installs[0];for(const phase of ["cold","relocated"])row[phase][1].outcome.api="foreign-arch/LeanBridge/Recursive.pm";}
	, "wrong observation code": r=>{r.records["reviewed-ir"].stock.callers.observer="0".repeat(64);}
	, "foreign loaded facade": r=>{r.records["ordinary-source"].stock.executions[0].client.installs[0].cold[0].loaded.modules["LeanBridge/Recursive.pm"].path="foreign.pm";}
	, "wrong loaded native bytes": r=>{r.records["reviewed-ir"].stock.executions[0].client.installs[1].relocated[1].loaded.native[0].sha256="0".repeat(64);}
	, "self-consistent forged loaded provider": r=>{const row=r.records["ordinary-source"].stock.executions[0].client.installs[0];for(const phase of ["cold","relocated"])row[phase][0].loaded.native[0].sha256="0".repeat(64);row.providers=hash(row.cold.map(v=>v.loaded));}
	, "rebuilt native payload": r=>{r.records["ordinary-source"].stock.executions[1].traces[1]["runtime-trace"].nativePayloadUnchanged=false;}
	, "wrong fallback source": r=>{r.records["reviewed-ir"].stock.executions[0].traces[1]["component-install"].sourceSha256="0".repeat(64);}
	, "missing fallback command": r=>{r.records["ordinary-source"].stock.executions[2].traces[1]["component-install"].commands.pop();}
	, "self-consistent extra adapter": r=>{const e=r.records["reviewed-ir"].stock.executions[0],files=e.traces[0]["installed-files"];files["lib/perl5/manual-adapter.pm"]={bytes: 1,sha256: sha256("x")};e.client.installs[0].files=hash(files);}
};
for(const [name,mutate] of Object.entries(mutations))test("full recursive Envelope installed acceptance refuses "+name,()=>{
	const r=JSON.parse(raw),before=hash(r);mutate(r);assert.notEqual(hash(r),before,"mutation must change actual evidence");assert.throws(()=>perlEnvelopeCases(JSON.parse(original),r,new Set()));
});
for(const [name,mutate] of Object.entries({
	"unrelated original replay": r=>{r.provenance.verification.job=1;}
	, "changed original compiler data": r=>{r.records["ordinary-source"].data.model.exports.pop();}
	, "wrong original package": r=>{r.records["reviewed-ir"].opened.facts.receipt="0".repeat(64);}
	, "missing original ABI": r=>{r.records["ordinary-source"].stock.executions.pop();}
	, "missing original runtime trace": r=>{delete r.records["reviewed-ir"].stock.executions[0].traces[1]["runtime-trace"];}
	, "callback witness substituted": r=>{r.scope="independent-installed-perl-checked-callbacks";}
}))test("full recursive Envelope original controls refuse "+name,()=>{const c=JSON.parse(original),before=hash(c);mutate(c);assert.notEqual(hash(c),before);assert.throws(()=>checkPerlEnvelopeControl(c));});

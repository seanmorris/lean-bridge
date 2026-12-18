/** @file Full synchronous leased-iterator compiler and stock-install evidence qualifies two signatures, not repeated protocol or interpreter counts. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlCursorCases} from "../scripts/lib/perl-cursor-evidence.mjs";
import {installedPerlCursorCases} from "../scripts/lib/perl-cursor-keys.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-cursor-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-cursor-installs.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("full eight-export Dials authors qualify exactly two signatures, not protocols, leased errors, ABIs, modes or physical placements",()=>{
	const c=JSON.parse(original),r=JSON.parse(raw),expected=["ordinary-source","reviewed-ir"].map(route=>"perl/iterator/"+route+"/signature");assert.deepEqual(perlCursorCases(c,r,new Set()),expected);assert.deepEqual(installedPerlCursorCases(original,raw,new Set()),expected);for(const occupied of [new Set(expected),new Set([expected[1]])])assert.throws(()=>perlCursorCases(c,r,occupied));assert.throws(()=>perlCursorCases(c,c,new Set()));const captures=Object.values(r.records).flatMap(v=>v.captures);assert.equal(captures.length,4);assert.equal(new Set(captures.flatMap(v=>[v.author,v.output])).size,8);for(const receipt of [c,r])
	{
		assert.equal(Object.values(receipt.stock).flatMap(s=>s.executions.flatMap(e=>e.runs)).length,16);assert.deepEqual(Object.values(receipt.records).map(v=>v.data.api.declarations.length),[8,8]);assert.equal(Object.values(receipt.stock).flatMap(s=>s.executions.flatMap(e=>e.runs.flatMap(v=>[...v.row.coldProviders,...v.row.relocatedProviders]))).length,128);
	}
});
test("historical, reversed, altered or noncanonical raw iterator receipts never enter the installed ledger",()=>{
	for(const [c,r]of [[raw,original],[original,original],[original,Buffer.concat([raw,Buffer.from("\n")])],[Buffer.concat([original,Buffer.from("\n")]),raw]])assert.throws(()=>installedPerlCursorCases(c,r,new Set()));
});
const mutations={
	"historical product credit": r=>{r.product=JSON.parse(original).product;}
	, "unrelated verifier": r=>{r.verifier="0".repeat(40);}
	, "unrelated hosted job": r=>{r.provenance.hosted.job=1;}
	, "wrong upload": r=>{r.provenance.uploads["reviewed-ir"].id=1;}
	, "wrong chronological log": r=>{r.provenance.log="0".repeat(64);}
	, "forged comparison": r=>{r.provenance.comparison="0".repeat(64);}
	, "lost independently reviewed author": r=>{delete r.records["reviewed-ir"];}
	, "missing second cold build": r=>{r.records["ordinary-source"].captures.pop();}
	, "reused source root": r=>{r.records["reviewed-ir"].captures[0].author=r.records["ordinary-source"].captures[0].author;}
	, "source/output alias": r=>{const c=r.records["ordinary-source"].captures[1];c.output=c.author;}
	, "enabled compiler cache": r=>{r.records["reviewed-ir"].captures[0].cache.policy="read-write";}
	, "stale forwarded dependency snapshot": r=>{r.records["ordinary-source"].captures[1].snapshot="0".repeat(64);}
	, "changed source inventory": r=>{r.sources.codeTree="0".repeat(64);}
	, "lost leased iterator export": r=>{r.records["ordinary-source"].data.api.declarations.pop();}
	, "changed native resource ledger": r=>{r.records["reviewed-ir"].data.component.binding.resourceLedger.sha256="0".repeat(64);}
	, "changed full compiler evidence": r=>{r.records["ordinary-source"].data.evidence.configurationSha256="0".repeat(64);}
	, "changed actual returned manifest": r=>{r.records["reviewed-ir"].data.manifest.nativeRuntimeIdentity="0".repeat(64);}
	, "changed packaged loader bytes": r=>{r.records["ordinary-source"].opened.roles.component.manifest.files["lib/LeanBridge/Dials.pm"]="0".repeat(64);}
	, "missing runtime archive member": r=>{const files=r.records["reviewed-ir"].opened.roles.runtime.files,key=Object.keys(files).find(n=>n.endsWith("/libleanshared.so"));assert.ok(key);delete files[key];}
	, "lost explicit compiler ABI": r=>{r.records["ordinary-source"].group.perls.pop();}
	, "wrong compiler threading": r=>{r.records["reviewed-ir"].captures[0].perls[0].identity.useithreads="";}
	, "missing stock interpreter": r=>{r.stock["ordinary-source"].executions.pop();}
	, "missing XS-only fallback": r=>{r.stock["reviewed-ir"].executions[0].runs.pop();}
	, "wrong actual stock executable": r=>{r.stock["ordinary-source"].executions[0].runs[0].row.interpreter.executableSha256="0".repeat(64);}
	, "manual runtime request": r=>{r.stock["reviewed-ir"].executions[0].runs[0].resolution.requested.push("LeanBridge::Runtime");}
	, "changed sealed loader template": r=>{r.stock["ordinary-source"].template+="\n";}
	, "changed original public caller": r=>{r.stock["reviewed-ir"].executions[0].callers["consumer.pl"]="0".repeat(64);}
	, "lost relocated shutdown check": r=>{r.stock["ordinary-source"].executions[0].runs[0].row.relocated.modes.shutdown="passed\n";}
	, "Unit confused with EOF": r=>{const row=r.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.units[0]=[];}
	, "factory confused with step failure": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.factory=row[phase].observation.step;}
	, "lost original leased error payload identity": r=>{const row=r.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.ticket[3]=0;}
	, "failed final owner cleanup": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.ticket[5]=2;}
	, "failed recovery": r=>{const row=r.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.recovered=[];}
	, "unexpected asynchronous framework": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.async_loaded=1;}
	, "wrong observer source": r=>{r.stock["reviewed-ir"].executions[0].callers["ObserveCursor.pm"]="0".repeat(64);}
	, "foreign actual interpreter": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["coldProviders","relocatedProviders"])row[phase][0].executable.path="/foreign/bin/perl";}
	, "foreign mapped native provider": r=>{const row=r.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["coldProviders","relocatedProviders"])row[phase][0].native[0].path="foreign.so";}
	, "rebuilt native payload": r=>{r.stock["ordinary-source"].executions[0].runs[1].traces.Dials.trace.nativePayloadUnchanged=false;}
	, "self-consistent extra adapter": r=>{const run=r.stock["reviewed-ir"].executions[0].runs[0];run.files["lib/perl5/adapter.pm"]={bytes: 1,sha256: sha256("x")};run.row.files=hash(run.files);}
};
for(const [name,edit]of Object.entries(mutations))test("complete installed iterator acceptance rejects "+name,()=>{
	const r=JSON.parse(raw),before=hash(r);edit(r);assert.notEqual(hash(r),before,"mutation must change actual evidence");assert.throws(()=>perlCursorCases(JSON.parse(original),r,new Set()));
});

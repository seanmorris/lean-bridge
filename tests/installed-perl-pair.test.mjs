/** @file Genuine full Gauge/Inspector cold builds, semantic review refusal and stock applications qualify only two host-field cells. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlPairCases} from "../scripts/lib/perl-pair-evidence.mjs";
import {installedPerlPairCases} from "../scripts/lib/perl-pair-keys.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-pair-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-pair-installs.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("full Gauge and independent Inspector packages qualify exactly two fields, not peer exports, cold builds, ABIs, modes or placements",()=>{
	const c=JSON.parse(original),r=JSON.parse(raw),expected=["ordinary-source","reviewed-ir"].map(route=>"perl/host-object/"+route+"/field");assert.deepEqual(perlPairCases(c,r,new Set()),expected);assert.deepEqual(installedPerlPairCases(original,raw,new Set()),expected);for(const occupied of [new Set(expected),new Set([expected[1]])])assert.throws(()=>perlPairCases(c,r,occupied));assert.throws(()=>perlPairCases(c,c,new Set()));const captures=Object.values(r.records).flatMap(v=>v.captures);assert.equal(captures.length,6);const refusal=r.records["reviewed-ir"].refusal;assert.equal(new Set([...captures,refusal].flatMap(v=>[v.author,v.output])).size,14);for(const receipt of [c,r])
	{
		assert.equal(Object.values(receipt.stock).flatMap(s=>s.executions.flatMap(e=>e.runs)).length,16);assert.deepEqual(Object.values(receipt.records).map(v=>v.data.api.declarations.length).sort(),[1,5,5]);assert.equal(Object.values(receipt.stock).flatMap(s=>s.executions.flatMap(e=>e.runs.flatMap(v=>[...v.row.cold,...v.row.relocated]))).length,128);
	}
});
test("noncanonical, historical, reversed or substituted host-field receipts never enter the installed ledger",()=>{
	for(const [c,r]of [[raw,original],[original,original],[original,Buffer.concat([raw,Buffer.from("\n")])],[Buffer.concat([original,Buffer.from("\n")]),raw]])assert.throws(()=>installedPerlPairCases(c,r,new Set()));
});
const mutations={
	"historical product credit": r=>{r.product=JSON.parse(original).product;}
	, "unrelated verifier": r=>{r.verifier="0".repeat(40);}
	, "unrelated hosted job": r=>{r.provenance.hosted.job=1;}
	, "substituted upload": r=>{r.provenance.uploads["reviewed-ir"].id=1;}
	, "wrong chronological log": r=>{r.provenance.log="0".repeat(64);}
	, "forged comparison": r=>{r.provenance.comparison="0".repeat(64);}
	, "missing independent peer": r=>{delete r.records.peer;}
	, "lost reviewed author": r=>{delete r.records["reviewed-ir"];}
	, "missing second peer build": r=>{r.records.peer.captures.pop();}
	, "reused source root": r=>{r.records["reviewed-ir"].captures[0].author=r.records["ordinary-source"].captures[0].author;}
	, "source/output alias": r=>{const c=r.records.peer.captures[1];c.output=c.author;}
	, "enabled compiler cache": r=>{r.records["ordinary-source"].captures[0].cache.policy="read-write";}
	, "stale compiler dependency snapshot": r=>{r.records["reviewed-ir"].captures[1].snapshot="0".repeat(64);}
	, "changed source inventory": r=>{r.sources.codeTree="0".repeat(64);}
	, "lost host-field export": r=>{r.records["ordinary-source"].data.api.declarations.pop();}
	, "changed complete native binding": r=>{r.records["reviewed-ir"].data.component.binding.librarySha256="0".repeat(64);}
	, "changed compiled import identity": r=>{r.records.peer.data.evidence.hostImportsSourceSha256="0".repeat(64);}
	, "changed actual returned manifest": r=>{r.records["ordinary-source"].data.manifest.nativeRuntimeIdentity="0".repeat(64);}
	, "changed package loader bytes": r=>{r.records["reviewed-ir"].opened.roles.component.manifest.files["lib/LeanBridge/Gauge.pm"]="0".repeat(64);}
	, "missing runtime archive member": r=>{const files=r.records.peer.opened.roles.runtime.files,key=Object.keys(files).find(n=>n.endsWith("/libleanshared.so"));assert.ok(key);delete files[key];}
	, "lost explicit compiler ABI": r=>{r.records["reviewed-ir"].group.perls.pop();}
	, "wrong compiler threading": r=>{r.records.peer.captures[0].perls[0].identity.useithreads="";}
	, "missing semantic refusal": r=>{delete r.records["reviewed-ir"].refusal;}
	, "stale rather than semantic refusal": r=>{r.records["reviewed-ir"].refusal.error.code="stale-lake-snapshot";}
	, "unchanged negative snapshot": r=>{r.records["reviewed-ir"].refusal.snapshot=r.records["reviewed-ir"].captures[0].snapshot;}
	, "negative source root reuse": r=>{r.records["reviewed-ir"].refusal.author=r.records.peer.captures[0].author;}
	, "negative published release": r=>{r.records["reviewed-ir"].refusal.noRelease=false;}
	, "missing stock interpreter": r=>{r.stock["ordinary-source"].executions.pop();}
	, "missing fallback installation": r=>{r.stock["reviewed-ir"].executions[0].runs.pop();}
	, "wrong stock interpreter bytes": r=>{r.stock["ordinary-source"].executions[0].runs[0].row.interpreter.executableSha256="0".repeat(64);}
	, "manual runtime wiring": r=>{r.stock["reviewed-ir"].executions[0].runs[0].resolution.requested.push("LeanBridge::Runtime");}
	, "changed sealed loader template": r=>{r.stock["ordinary-source"].templates.Gauge+="\n";}
	, "missing relocated import order": r=>{r.stock["reviewed-ir"].executions[0].runs[0].row.relocated.pop();}
	, "skipped original application": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase][0].source="0".repeat(64);}
	, "lost identity and copy checks": r=>{const row=r.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase][0].output="passed\n";}
	, "lost rollback and recovery": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase][1].output="passed\n";}
	, "foreign actual interpreter": r=>{const row=r.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["coldProviders","relocatedProviders"])row[phase][0].executable.path="/foreign/bin/perl";}
	, "foreign mapped native provider": r=>{const row=r.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["coldProviders","relocatedProviders"])row[phase][0].native[0].path="foreign.so";}
	, "wrong read-only observer": r=>{r.stock["ordinary-source"].executions[0].callers["ObservePackages.pm"]="0".repeat(64);}
	, "rebuilt Inspector native payload": r=>{r.stock["reviewed-ir"].executions[0].runs[1].traces.Inspector.trace.nativePayloadUnchanged=false;}
	, "self-consistent extra adapter": r=>{const run=r.stock["ordinary-source"].executions[0].runs[0];run.files["lib/perl5/adapter.pm"]={bytes: 1,sha256: sha256("x")};run.row.files=hash(run.files);}
};
for(const [name,edit]of Object.entries(mutations))test("complete host-field acceptance rejects "+name,()=>{
	const r=JSON.parse(raw),before=hash(r);edit(r);assert.notEqual(hash(r),before,"mutation must change actual evidence");assert.throws(()=>perlPairCases(JSON.parse(original),r,new Set()));
});

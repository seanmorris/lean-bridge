/** @file Full actual original host-field records and stock traces, not a source-only or worker-profile surrogate. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlPairControl} from "../scripts/lib/perl-pair-evidence.mjs";
const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-pair-control.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("original host-field controls retain all three compiled authors and sixteen real stock installations",()=>{
 const c=JSON.parse(bytes);assert.equal(sha256(bytes),"c144450cdbe4cb190146c82181c6a2226d78bfeffef2e0b39bfaa6c8eee5c351");assert.equal(bytes.toString(),canonicalJson(c));checkPerlPairControl(c);assert.deepEqual(Object.keys(c.records).sort(),["ordinary-source","peer","reviewed-ir"]);assert.equal(Object.values(c.stock).flatMap(s=>s.executions.flatMap(e=>e.runs)).length,16);for(const route of ["ordinary-source","reviewed-ir"])assert.equal(c.records[route].data.api.declarations.length,5);assert.equal(c.records.peer.data.api.declarations.length,1);
});
for(const [name,edit]of Object.entries({
	"unrelated replay": c=>{c.provenance.verification.hosted.job=1;}
	, "changed complete API": c=>{c.records["ordinary-source"].data.api.declarations.pop();}
	, "missing independent Inspector": c=>{delete c.records.peer;}
	, "changed native binding": c=>{c.records["reviewed-ir"].data.component.binding.librarySha256="0".repeat(64);}
	, "stale dependency snapshot": c=>{c.records["ordinary-source"].data.evidence.lake.snapshotSha256="0".repeat(64);}
	, "missing stock ABI": c=>{c.stock["ordinary-source"].executions.pop();}
	, "missing XS fallback": c=>{c.stock["reviewed-ir"].executions[0].runs.pop();}
	, "explicit shared runtime request": c=>{c.stock["ordinary-source"].executions[0].runs[0].resolution.requested.push("LeanBridge::Runtime");}
	, "forged loader template": c=>{c.stock["reviewed-ir"].templates.Gauge+="\n";}
	, "missing import-order call": c=>{const r=c.stock["ordinary-source"].executions[0].runs[0].row;r.cold.pop();r.relocated.pop();}
	, "changed original caller": c=>{const r=c.stock["reviewed-ir"].executions[0].runs[0].row;for(const p of ["cold","relocated"])r[p][0].source="0".repeat(64);}
	, "changed original observer": c=>{c.stock["ordinary-source"].executions[0].callers["installed-origin.pl"]="0".repeat(64);}
	, "foreign mapped native provider": c=>{const r=c.stock["reviewed-ir"].executions[0].runs[0].row;for(const p of ["coldProviders","relocatedProviders"])r[p][0].native[0].path="lib/foreign.so";}
	, "rebuilt native payload": c=>{c.stock["ordinary-source"].executions[0].runs[1].traces.Gauge.trace.nativePayloadUnchanged=false;}
	, "extra adapter with self-consistent inventory": c=>{const r=c.stock["reviewed-ir"].executions[0].runs[0];r.files["lib/perl5/adapter.pm"]={bytes: 1,sha256: sha256("x")};r.row.files=hash(r.files);}
}))test("full original host-field controls refuse "+name,()=>{const c=JSON.parse(bytes),before=hash(c);edit(c);assert.notEqual(hash(c),before);assert.throws(()=>checkPerlPairControl(c));});

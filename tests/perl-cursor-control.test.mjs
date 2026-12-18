/** @file Require actual original full leased-iterator packages and every independent stock installation, not a declared signature alone. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlCursorControl} from "../scripts/lib/perl-cursor-evidence.mjs";
const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-cursor-control.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("original iterator controls retain both full eight-export authors and sixteen real stock installations",()=>{
	const c=JSON.parse(bytes);assert.equal(sha256(bytes),"dc32c96cc3becbe4229e6603766607f7fc576d7fbaf24ef33d6c6faba6e7c8bd");assert.equal(bytes.toString(),canonicalJson(c));checkPerlCursorControl(c);assert.equal(Object.values(c.stock).flatMap(s=>s.executions.flatMap(e=>e.runs)).length,16);for(const route of ["ordinary-source","reviewed-ir"])assert.equal(c.records[route].data.api.declarations.length,8);
});
for(const [name,edit]of Object.entries({
	"unrelated replay": c=>{c.provenance.verification.hosted.job=1;}
	, "changed complete API": c=>{c.records["ordinary-source"].data.api.declarations.pop();}
	, "lost reviewed author": c=>{delete c.records["reviewed-ir"];}
	, "changed native resource ledger": c=>{c.records["reviewed-ir"].data.component.binding.resourceLedger.sha256="0".repeat(64);}
	, "stale dependency snapshot": c=>{c.records["ordinary-source"].data.evidence.lake.snapshotSha256="0".repeat(64);}
	, "missing stock interpreter": c=>{c.stock["ordinary-source"].executions.pop();}
	, "missing XS-only fallback": c=>{c.stock["reviewed-ir"].executions[0].runs.pop();}
	, "manual runtime request": c=>{c.stock["ordinary-source"].executions[0].runs[0].resolution.requested.push("LeanBridge::Runtime");}
	, "forged loader template": c=>{c.stock["reviewed-ir"].template+="\n";}
	, "changed original caller": c=>{c.stock["ordinary-source"].executions[0].callers["consumer.pl"]="0".repeat(64);}
	, "lost shutdown check": c=>{const row=c.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].modes.shutdown="passed\n";}
	, "Unit confused with EOF": c=>{const row=c.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.units[0]=[];}
	, "lost typed error resource owner": c=>{const row=c.stock["reviewed-ir"].executions[0].runs[0].row;for(const phase of ["cold","relocated"])row[phase].observation.ticket[5]=2;}
	, "foreign mapped native provider": c=>{const row=c.stock["ordinary-source"].executions[0].runs[0].row;for(const phase of ["coldProviders","relocatedProviders"])row[phase][0].native[0].path="foreign.so";}
	, "rebuilt native payload": c=>{c.stock["reviewed-ir"].executions[0].runs[1].traces.Dials.trace.nativePayloadUnchanged=false;}
	, "extra adapter with self-consistent inventory": c=>{const run=c.stock["ordinary-source"].executions[0].runs[0];run.files["lib/perl5/adapter.pm"]={bytes: 1,sha256: sha256("x")};run.row.files=hash(run.files);}
}))test("complete original iterator controls refuse "+name,()=>{const c=JSON.parse(bytes),before=hash(c);edit(c);assert.notEqual(hash(c),before);assert.throws(()=>checkPerlCursorControl(c));});

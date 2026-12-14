/** @file All actual original/repaired stock Rust replays retain their complete contracts under strict runtime diagnostics. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockRustStderrAudit,readRustStderrAuditSources,rustStderrAuditKeys,rustStderrAuditSources} from "../scripts/lib/stock-rust-stderr-audit.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/rust-stderr-audit.json",import.meta.url)),hash=v=>sha256(canonicalJson(v));
test("twelve actual stock Rust replays preserve every complete original/repaired contract under the guarded application boundary",()=>{
	const r=JSON.parse(raw);assert.equal(sha256(raw),"b0540495b689ce9cb05bac95a49a3e675baf4a68861bbda3a404c59da93866d0");assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(readRustStderrAuditSources(),rustStderrAuditSources);checkStockRustStderrAudit(r);assert.equal(rustStderrAuditKeys.length,12);for(const family of ["dials","journal","pair"])assert.equal(Object.keys(r.records).filter(k=>k.startsWith(family+"/")).length,4);
});
for(const [name,edit]of Object.entries({
	"unrelated guard revision": r=>{r.guardCommit="0".repeat(40);}
	, "unrelated verifier at execution": r=>{r.verifier="0".repeat(40);}
	, "unobserved runtime checker source": r=>{r.sources["scripts/lib/stock-checked-child.mjs"]="0".repeat(64);}
	, "changed worker source": r=>{r.sources["scripts/stock-rust-pair-host.mjs"]="0".repeat(64);}
	, "missing original author replay": r=>{delete r.records["dials/ordinary-source/control"];}
	, "missing repaired author replay": r=>{delete r.records["journal/reviewed-ir/repair"];}
	, "incorrect accepted baseline": r=>{r.records["pair/ordinary/repair"].baseline="0".repeat(64);}
	, "missing relocation": r=>{delete r.records["dials/reviewed-ir/repair"].stock.observations.relocated;}
	, "changed original public output": r=>{r.records["journal/ordinary-source/control"].stock.observations.installed.original.stdout="passed\n";}
	, "changed boundary output": r=>{r.records["dials/ordinary-source/repair"].stock.observations.installed.boundary.stdout="passed\n";}
	, "changed shared-runtime archive": r=>{r.records["journal/reviewed-ir/control"].stock.archives.runtime="0".repeat(64);}
	, "manual runtime request": r=>{r.records["dials/ordinary-source/repair"].stock.graph.direct.push("lean-bridge-task-runtime");}
	, "lost normal exit cleanup": r=>{r.records["pair/reviewed/repair"].stock.normalExitCleanup=false;}
	, "accepted foreign owner": r=>{r.records["pair/ordinary/control"].stock.rejected.wrongOwnerRejected=false;}
	, "invented extra matrix credit": r=>{r.matrixCases=["rust/io/ordinary-source/signature"];}
}))test("strict stock Rust process audit rejects "+name,()=>{const r=JSON.parse(raw),before=hash(r);edit(r);assert.notEqual(hash(r),before);assert.throws(()=>checkStockRustStderrAudit(r));});

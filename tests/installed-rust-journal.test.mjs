/** @file Actual stock controls constrain every Rust direct IO, lifecycle, resolver and relocation claim. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRustJournalControl,rustJournalCases,installedRustJournalCases} from "../scripts/lib/rust-journal-keys.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/rust-journal-control.json",import.meta.url));
test("both historical Rust packages resolve by name and verify original, boundary, state and normal-exit cleanup after relocation",()=>{
	assert.equal(sha256(raw),"0677a77ea923a7c8574ca3252540d92bfbef2e270f452a298fbf6cfd87f61be4");const r=checkRustJournalControl(JSON.parse(raw));assert.equal(raw.toString(),canonicalJson(r));assert.equal(Object.keys(r.records).length,2);assert.throws(()=>rustJournalCases(r,r,new Set()));
});
for(const [name,edit] of Object.entries({
	"repaired-product credit": r=>{r.product="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";}
	, "wrong original job": r=>{r.provenance.hosted.job=1;}
	, "missing author route": r=>{delete r.records["reviewed-ir"];}
	, "changed compiler selection": r=>{r.records["ordinary-source"].data.elaboration.selection.synchronousIO=false;}
	, "changed independent review": r=>{r.records["reviewed-ir"].data.ir.declarations.pop();}
	, "changed exact archive": r=>{r.records["ordinary-source"].opened.facts.crates.pair.component.artifacts[0].sha256="0".repeat(64);}
	, "missing public adapter": r=>{delete r.records["reviewed-ir"].opened.files.component["src/lib.rs"];}
	, "wrong named Cargo request": r=>{r.records["ordinary-source"].stock.graph.direct=["other"];}
	, "wrong selected version": r=>{r.records["reviewed-ir"].stock.graph.provider.version="2.0.0";}
	, "missing original caller": r=>{delete r.records["ordinary-source"].stock.observations.installed["original"];}
	, "missing relocated placement": r=>{delete r.records["reviewed-ir"].stock.observations.relocated;}
	, "missing direct IO drop cleanup": r=>{r.records["ordinary-source"].stock.observations.installed["original"].state="open";}
	, "missing native registry cleanup": r=>{r.records["ordinary-source"].stock.normalExitCleanup=false;}
	, "changed exception or recovery": r=>{r.records["reviewed-ir"].stock.observations.relocated["boundary"].stdout="{}\n";}
	, "unshipped package provider": r=>{r.records["ordinary-source"].opened.facts.libraries["unshipped.so"]={bytes: 1,sha256: "0".repeat(64)};}
	, "manual runtime requirement": r=>{r.records["ordinary-source"].stock.graph.direct.push("lean-bridge-task-runtime");}
	, "enabled async runtime feature": r=>{r.records["reviewed-ir"].stock.graph.provider.features=["async"];}
	, "missing runtime selection": r=>{const s=r.records["ordinary-source"].stock;s.resolved=s.resolved.filter(p=>p.name!=="lean-bridge-task-runtime");}
	, "stale graph-family seed": r=>{r.registry.packages.find(p=>p.directory==="cfg-if-1.0.5").checksum="0".repeat(64);}
	, "changed original caller bytes": r=>{r.sources["tests/fixtures/native-sync-io-clients/consumer.rs"]="0".repeat(64);}
	, "wrong stock guest": r=>{r.records["reviewed-ir"].stock.image="sha256:"+"0".repeat(64);}
}))test("reject stock Rust direct IO control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkRustJournalControl(r));});
const current=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/rust-journal-installs.json",import.meta.url));
test("both repaired Rust releases qualify two signature sites, not repeated protocols, calls, builds or relocations",()=>{
	const expected=["rust/io/ordinary-source/signature","rust/io/reviewed-ir/signature"];assert.deepEqual(installedRustJournalCases(raw,current,new Set()),expected);assert.throws(()=>installedRustJournalCases(raw,current,new Set(expected)));assert.throws(()=>installedRustJournalCases(raw,raw,new Set()));
});
for(const [name,edit] of Object.entries({
	"historical compiler credit": r=>{r.product=JSON.parse(raw).product;}
	, "unrelated repaired producer": r=>{r.provenance.hosted.job=1;}
	, "substituted original upload": r=>{r.provenance.uploads["ordinary-source"].id+=1;}
	, "invented producer log": r=>{r.provenance.log="0".repeat(64);}
	, "missing clean build": r=>{r.records["reviewed-ir"].trials.pop();}
	, "reused author root": r=>{const t=r.records["ordinary-source"].trials;t[1].capture.author=t[0].capture.author;}
	, "enabled compiler cache": r=>{r.records["reviewed-ir"].trials[0].capture.cache.policy="read-write";}
	, "an invented Lake snapshot": r=>{r.records["ordinary-source"].trials[1].capture.snapshot="0".repeat(64);}
	, "missing compiled Lake evidence": r=>{delete r.records["reviewed-ir"].trials[1].data.elaboration.lake;}
	, "relabeled invocation route": r=>{r.records["ordinary-source"].trials[0].capture.route="reviewed-ir";}
	, "changed native compiler profile": r=>{r.records["reviewed-ir"].trials[0].data.manifest.profile="native-library-v1";}
	, "substituted archive": r=>{r.records["ordinary-source"].opened.facts.crates.pair.component.artifacts[0].sha256="0".repeat(64);}
	, "unrequested Cargo": r=>{r.records["reviewed-ir"].stock.graph.direct=["other"];}
	, "missing original program": r=>{delete r.records["ordinary-source"].stock.observations.installed["original"];}
	, "missing relocated boundary program": r=>{delete r.records["reviewed-ir"].stock.observations.relocated["boundary"];}
	, "failed direct IO drop cleanup": r=>{r.records["ordinary-source"].stock.observations.relocated["original"].state="open";}
	, "changed unit/error/recovery results": r=>{r.records["reviewed-ir"].stock.observations.installed["boundary"].stdout="{}\n";}
	, "another Rust compiler": r=>{r.records["ordinary-source"].stock.rustc="0".repeat(64);}
	, "unshipped package native code": r=>{r.records["reviewed-ir"].opened.facts.libraries["foreign.so"]={bytes: 1,sha256: "0".repeat(64)};}
	, "manual runtime requirement": r=>{r.records["ordinary-source"].stock.graph.direct.push("lean-bridge-task-runtime");}
	, "enabled async runtime": r=>{r.records["reviewed-ir"].stock.graph.provider.features=["async"];}
	, "missing selected runtime": r=>{const s=r.records["ordinary-source"].stock;s.resolved=s.resolved.filter(p=>p.name!=="lean-bridge-task-runtime");}
	, "wrong runtime archive": r=>{r.records["reviewed-ir"].stock.archives.runtime="0".repeat(64);}
	, "missing source removal": r=>{r.records["ordinary-source"].stock.sourceRemoved=false;}
	, "missing normal-exit cleanup": r=>{r.records["reviewed-ir"].stock.normalExitCleanup=false;}
	, "unknown caller executable": r=>{r.records["ordinary-source"].stock.executables.unexpected="0".repeat(64);}
	, "stale dependency seed": r=>{r.registry.packages.find(p=>p.directory==="cfg-if-1.0.5").checksum="0".repeat(64);}
}))test("reject repaired Rust direct IO receipt with "+name,()=>{const r=JSON.parse(current);edit(r);assert.throws(()=>rustJournalCases(JSON.parse(raw),r,new Set()));});

/** @file Actual Gauge/Inspector stock executions constrain every ownership, package-resolution and relocation claim. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRustPairControl,rustPairInstalledCases,installedStockRustPairCases} from "../scripts/lib/rust-pair-installed-keys.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/rust-pair-control.json",import.meta.url));
test("both original Gauge authors and Inspector pass named stock Cargo, foreign-owner rejection, both load orders and both placements",()=>{
	assert.equal(sha256(raw),"a90702ca6e42487da4202be5881e8aaf8309ad6d03f77a0184a8d2fed413df8a");const r=checkRustPairControl(JSON.parse(raw));assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(Object.keys(r.records).sort(),["ordinary","peer","reviewed"]);assert.equal(Object.keys(r.stock).length,2);
});
for(const [name,edit] of Object.entries({
	"repaired product credit": r=>{r.product="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";}
	, "wrong original producer": r=>{r.provenance.hosted.job=1;}
	, "missing reviewed author": r=>{delete r.records.reviewed;}
	, "missing independent Inspector": r=>{delete r.records.peer;}
	, "changed caller": r=>{r.sources["tests/fixtures/rust-host-record/consumer.rs"]="0".repeat(64);}
	, "changed field order": r=>{r.records.reviewed.data.ir.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();}
	, "changed native archive": r=>{r.records.ordinary.data.receipt.packages[0].artifacts[0].sha256="0".repeat(64);}
	, "missing public facade": r=>{delete r.records.reviewed.opened.files["src/lib.rs"];}
	, "missing runtime owner code": r=>{delete r.records.peer.opened.facts.runtime.files["src/owner.rs"];}
	, "different owner domain": r=>{r.records.peer.opened.facts.domainId="0".repeat(64);}
	, "missing stock reviewed install": r=>{delete r.stock.reviewed;}
	, "manual runtime requirement": r=>{r.stock.ordinary.graph.direct.push("lean-bridge-task-runtime");}
	, "missing automatic provider": r=>{r.stock.reviewed.graph.children.workshop=["num-bigint","sha2"];}
	, "async reactor": r=>{r.stock.ordinary.graph.provider.features.push("async");}
	, "wrong provider version": r=>{r.stock.reviewed.graph.provider.version="2.0.0";}
	, "wrong provider archive": r=>{r.stock.ordinary.archives["lean-bridge-task-runtime"]="0".repeat(64);}
	, "foreign Pair accepted": r=>{r.stock.reviewed.rejected.wrongOwnerRejected=false;}
	, "unrelated compile rejection": r=>{r.stock.ordinary.rejected.caller="0".repeat(64);}
	, "missing typed rejection": r=>{r.stock.reviewed.rejected.exitCode=0;}
	, "missing corrected source build": r=>{r.stock.ordinary.sourceRemoved=false;}
	, "missing load order": r=>{delete r.stock.reviewed.observations.installed["peer-first"];}
	, "missing relocation": r=>{delete r.stock.ordinary.observations.relocated;}
	, "changed lifetime or identity result": r=>{r.stock.reviewed.observations.relocated["workshop-first"].stdout="other\n";}
	, "missing normal-exit cleanup": r=>{r.stock.ordinary.normalExitCleanup=false;}
	, "unshipped native library": r=>{r.records.peer.opened.files["native/foreign.so"]={bytes: 1,sha256: "0".repeat(64)};}
	, "another compiler": r=>{r.stock.reviewed.rustc="0".repeat(64);}
	, "another stock guest": r=>{r.stock.ordinary.image="sha256:"+"0".repeat(64);}
	, "changed dependency seed": r=>{r.registry.packages.pop();}
}))test("reject original Rust Pair control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkRustPairControl(r));});
const current=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/rust-pair-installs.json",import.meta.url));
test("six actual repaired builds and both named Cargo combinations qualify only two host-object field sites",()=>{
	const expected=["rust/host-object/ordinary-source/field","rust/host-object/reviewed-ir/field"];assert.deepEqual(installedStockRustPairCases(raw,current,new Set()),expected);assert.throws(()=>installedStockRustPairCases(raw,current,new Set(expected)));assert.throws(()=>installedStockRustPairCases(raw,raw,new Set()));assert.throws(()=>rustPairInstalledCases(JSON.parse(raw),JSON.parse(raw),new Set()));
});
for(const [name,edit] of Object.entries({
	"historical compiler credit": r=>{r.product=JSON.parse(raw).product;}
	, "unrelated producer": r=>{r.provenance.hosted.job=1;}
	, "substituted Inspector upload": r=>{r.provenance.uploads.peer.id+=1;}
	, "invented producer log": r=>{r.provenance.log="0".repeat(64);}
	, "missing Gauge author": r=>{delete r.records.reviewed;}
	, "missing Inspector build": r=>{r.records.peer.trials.pop();}
	, "reused compiler source root": r=>{const t=r.records.ordinary.trials;t[1].capture.author=t[0].capture.author;}
	, "overlapping Gauge and Inspector output": r=>{r.records.peer.trials[0].capture.output=r.records.reviewed.trials[0].capture.output;}
	, "enabled compiler cache": r=>{r.records.reviewed.trials[0].capture.cache.policy="use";}
	, "invented Lake snapshot": r=>{r.records.peer.trials[1].capture.snapshot="0".repeat(64);}
	, "missing real Lake resolution": r=>{delete r.records.ordinary.trials[0].data.elaboration.lake;}
	, "changed reviewed field order": r=>{r.records.reviewed.trials[1].data.ir.types.find(t=>t.id==="lean:Gauge.Pair").fields.reverse();}
	, "changed compiler target profile": r=>{r.records.ordinary.trials[0].data.manifest.profile="native-rust-task-v1";}
	, "missing reordered-review check": r=>{delete r.records.reviewed.refusal;}
	, "issued release on a bad review": r=>{r.records.reviewed.refusal.noRelease=false;}
	, "wrong failure instead of review refusal": r=>{r.records.reviewed.refusal.error.code="unavailable-compiler";}
	, "refusal on a stale source snapshot": r=>{r.records.reviewed.refusal.snapshot=r.records.reviewed.trials[0].capture.snapshot;}
	, "reused negative compiler root": r=>{r.records.reviewed.refusal.author=r.records.ordinary.trials[0].capture.author;}
	, "missing generated public facade": r=>{delete r.records.reviewed.opened.files["src/lib.rs"];}
	, "different shared owner domain": r=>{r.records.peer.opened.facts.domainId="0".repeat(64);}
	, "missing native runtime bytes": r=>{delete r.records.peer.opened.facts.runtime.files["native/linux-x64/libleanshared.so"];}
	, "manual runtime requirement": r=>{r.stock.ordinary.graph.direct.push("lean-bridge-task-runtime");}
	, "enabled async feature": r=>{r.stock.reviewed.graph.provider.features.push("async");}
	, "missing component provider edge": r=>{r.stock.ordinary.graph.children.workshop=["num-bigint","sha2"];}
	, "wrong provider archive": r=>{r.stock.reviewed.archives["lean-bridge-task-runtime"]="0".repeat(64);}
	, "foreign Pair accepted": r=>{r.stock.ordinary.rejected.wrongOwnerRejected=false;}
	, "different negative caller": r=>{r.stock.reviewed.rejected.caller="0".repeat(64);}
	, "missing corrected source build": r=>{r.stock.ordinary.sourceRemoved=false;}
	, "missing cold load order": r=>{delete r.stock.reviewed.observations.installed["workshop-first"];}
	, "missing relocated load order": r=>{delete r.stock.ordinary.observations.relocated["peer-first"];}
	, "failed ownership or final release": r=>{r.stock.reviewed.observations.relocated["peer-first"].stdout="other\n";}
	, "another Rust compiler": r=>{r.stock.ordinary.rustc="0".repeat(64);}
	, "unknown binary digest": r=>{r.stock.reviewed.executable="unknown";}
	, "missing normal-exit cleanup": r=>{r.stock.ordinary.normalExitCleanup=false;}
	, "stale Cargo dependency seed": r=>{r.registry.packages.pop();}
}))test("reject repaired Rust Pair acceptance with "+name,()=>{const r=JSON.parse(current);edit(r);assert.throws(()=>rustPairInstalledCases(JSON.parse(raw),r,new Set()));});

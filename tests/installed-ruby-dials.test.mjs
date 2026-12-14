/** @file Actual stock controls constrain every Ruby iterator, lifecycle, resolver and relocation claim. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRubyDialsControl,rubyDialsCases,installedRubyDialsCases} from "../scripts/lib/ruby-dials-keys.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/ruby-dials-control.json",import.meta.url));
test("both historical Ruby packages resolve by name and run original, boundary, GC and shutdown callers after relocation",()=>{
	assert.equal(sha256(raw),"ff9a783e0244e84ba5673eddd93062b518a086f96c1e40d5eb60364549d64900");const r=checkRubyDialsControl(JSON.parse(raw));assert.equal(raw.toString(),canonicalJson(r));assert.equal(Object.keys(r.records).length,2);assert.throws(()=>rubyDialsCases(r,r,new Set()));
});
for(const [name,edit] of Object.entries({
	"repaired-product credit": r=>{r.product="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";}
	, "wrong original job": r=>{r.provenance.hosted.job=1;}
	, "missing author route": r=>{delete r.records["reviewed-ir"];}
	, "changed compiler selection": r=>{r.records["ordinary-source"].data.elaboration.selection.synchronousIO=false;}
	, "changed independent review": r=>{r.records["reviewed-ir"].data.ir.declarations.pop();}
	, "changed exact archive": r=>{r.records["ordinary-source"].opened.facts.package.artifacts[0].sha256="0".repeat(64);}
	, "missing public adapter": r=>{delete r.records["reviewed-ir"].opened.files["lib/lean_bridge/dials/sync_iterator.rb"];}
	, "wrong named Gem request": r=>{r.records["ordinary-source"].stock.resolution.requested=["other=1.0.0"];}
	, "wrong selected version": r=>{r.records["reviewed-ir"].stock.resolution.version="2.0.0";}
	, "missing original caller": r=>{delete r.records["ordinary-source"].stock.observations.installed.programs["consumer.rb"];}
	, "missing relocated placement": r=>{delete r.records["reviewed-ir"].stock.observations.relocated;}
	, "missing process shutdown cleanup": r=>{r.records["ordinary-source"].stock.observations.installed.programs["consumer.rb"].state="open";}
	, "changed exception or recovery": r=>{r.records["reviewed-ir"].stock.observations.relocated.programs["observations.rb"].stdout="{}\n";}
	, "unshipped loaded provider": r=>{r.records["ordinary-source"].stock.observations.installed.programs["consumer.rb"].libraries["unshipped.so"]={bytes: 1,sha256: "0".repeat(64)};}
	, "changed original caller bytes": r=>{r.sources["tests/fixtures/native-immediate-cursor/consumer.rb"]="0".repeat(64);}
	, "wrong stock guest": r=>{r.records["reviewed-ir"].stock.image="sha256:"+"0".repeat(64);}
}))test("reject stock Ruby iterator control with "+name,()=>{const r=JSON.parse(raw);edit(r);assert.throws(()=>checkRubyDialsControl(r));});
const current=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/ruby-dials-installs.json",import.meta.url));
test("both repaired Ruby releases qualify two signature sites, not repeated protocols, calls, builds or relocations",()=>{
	const expected=["ruby/iterator/ordinary-source/signature","ruby/iterator/reviewed-ir/signature"];assert.deepEqual(installedRubyDialsCases(raw,current,new Set()),expected);assert.throws(()=>installedRubyDialsCases(raw,current,new Set(expected)));assert.throws(()=>installedRubyDialsCases(raw,raw,new Set()));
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
	, "substituted archive": r=>{r.records["ordinary-source"].opened.facts.package.artifacts[0].sha256="0".repeat(64);}
	, "unrequested Gem": r=>{r.records["reviewed-ir"].stock.resolution.requested=["other=1.0.0"];}
	, "missing original program": r=>{delete r.records["ordinary-source"].stock.observations.installed.programs["consumer.rb"];}
	, "missing relocated boundary program": r=>{delete r.records["reviewed-ir"].stock.observations.relocated.programs["observations.rb"];}
	, "failed shutdown cleanup": r=>{r.records["ordinary-source"].stock.observations.relocated.programs["consumer.rb"].state="open";}
	, "changed unit/error/recovery results": r=>{r.records["reviewed-ir"].stock.observations.installed.programs["observations.rb"].stdout="{}\n";}
	, "another stock interpreter": r=>{r.records["ordinary-source"].stock.ruby="0".repeat(64);}
	, "unshipped loaded native code": r=>{r.records["reviewed-ir"].stock.observations.relocated.programs["consumer.rb"].libraries["foreign.so"]={bytes: 1,sha256: "0".repeat(64)};}
}))test("reject repaired Ruby iterator receipt with "+name,()=>{const r=JSON.parse(current);edit(r);assert.throws(()=>rubyDialsCases(JSON.parse(raw),r,new Set()));});

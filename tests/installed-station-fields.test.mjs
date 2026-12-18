/** @file Preserve actual field executions without confusing four host/author sites with repeated builds and calls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkStationControl,stationInstalledCases,installedStationFields} from "../scripts/lib/station-installed-keys.mjs";
const control=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/station-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/station-installs.json",import.meta.url));
test("both historical Station hosts execute the unchanged field caller before and after physical relocation",()=>{
	const r=checkStationControl(JSON.parse(control));assert.deepEqual(Object.keys(r.records),["php","ruby"]);assert.throws(()=>stationInstalledCases(r,r,new Set()));
});
test("eight actual compiler captures and stock installs qualify precisely four field sites",()=>{
	const expected=["php-native","ruby"].flatMap(host=>["ordinary-source","reviewed-ir"].map(route=>[host,"host-object",route,"field"].join("/")));
	assert.deepEqual(installedStationFields(control,raw,new Set()),expected);assert.throws(()=>installedStationFields(control,control,new Set()));assert.throws(()=>installedStationFields(control,raw,new Set(expected)));
	assert.throws(()=>installedStationFields(control,Buffer.concat([raw,Buffer.from("\n")]),new Set()));
});
for(const [name,change] of Object.entries({
	"historical product credit": r=>{r.product=JSON.parse(control).product;}
	, "an unrelated producer job": r=>{r.provenance.hosted.job=1;}
	, "a substituted original upload": r=>{r.provenance.uploads.php.id=r.provenance.uploads.ruby.id;}
	, "a changed public caller": r=>{r.inputs.php.clients["php-native"].sha256="0".repeat(64);}
	, "an unreviewed source change": r=>{r.inputs.ruby.sources["tests/fixtures/ruby-host-record/Workshop.lean"]="0".repeat(64);}
	, "a missing clean build": r=>{r.records.php.routes.ordinary.trials.pop();}
	, "an enabled compiler cache": r=>{r.records.php.routes.reviewed.trials[1].capture.cache.policy="read-write";}
	, "a reused compiler directory": r=>{const t=r.records.ruby.routes.ordinary.trials;t[1].capture.author=t[0].capture.author;}
	, "a fake passed snapshot": r=>{r.records.ruby.routes.reviewed.trials[1].capture.snapshot="0".repeat(64);}
	, "missing compiler-owned Lake evidence": r=>{delete r.records.php.routes.ordinary.trials[1].data.elaboration.lake;}
	, "a changed reviewed field order": r=>{r.records.php.routes.reviewed.trials[0].data.ir.types.find(t=>t.id==="lean:Station.Panel").fields.reverse();}
	, "a substituted Composer archive": r=>{r.records.php.routes.ordinary.opened.facts.archive.sha256="0".repeat(64);}
	, "a substituted gem receipt": r=>{r.records.ruby.routes.reviewed.opened.facts.manifest="0".repeat(64);}
	, "an extra installed file": r=>{r.records.ruby.routes.ordinary.opened.files["foreign.so"]={bytes: 1,sha256: "0".repeat(64)};}
	, "manual PHP dependency wiring": r=>{r.records.php.routes.ordinary.stock.direct["brick/math"]="1.0.0";}
	, "a missing PHP location": r=>{delete r.records.php.routes.reviewed.stock.observations.relocated;}
	, "a failed Ruby lifetime check": r=>{r.records.ruby.routes.ordinary.stock.observations.installed.stdout="";}
	, "a missing loaded provider": r=>{r.records.ruby.routes.reviewed.stock.observations.relocated.libraries={};}
	, "a substituted PHP API": r=>{r.records.php.routes.ordinary.stock.observations.installed.api="0".repeat(64);}
	, "a modified original Ruby caller": r=>{r.records.ruby.routes.reviewed.stock.observations.relocated.caller="0".repeat(64);}
	, "another stock Ruby version": r=>{r.records.ruby.routes.ordinary.stock.version="ruby 3.2.0";}
	, "another consumer image": r=>{r.records.php.routes.ordinary.stock.image="sha256:"+"0".repeat(64);}
}))test("reject Station field receipt with "+name,()=>{const r=JSON.parse(raw);change(r);assert.throws(()=>stationInstalledCases(JSON.parse(control),r,new Set()));});
for(const [name,change] of Object.entries({
	"an unrelated original run": r=>{r.provenance.hosted.run=1;}
	, "a changed historical source": r=>{r.inputs.php.testSha="0".repeat(64);}
	, "an absent historical Ruby route": r=>{delete r.records.ruby.routes.reviewed;}
	, "a changed historical field layout": r=>{r.records.php.routes.ordinary.opened.facts.sites.members.reverse();}
	, "a changed historical lifetime result": r=>{r.records.ruby.routes.reviewed.stock.observations.relocated.stdout="";}
	, "an absent historical loaded library": r=>{r.records.php.routes.reviewed.stock.observations.installed.libraries={};}
}))test("reject independent Station control with "+name,()=>{const r=JSON.parse(control);change(r);assert.throws(()=>checkStationControl(r));});

/** @file Full Python nominal input positions require exact compiled models, original packages and both actual interpreter installs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedPythonNominalCases,pythonNominalCases} from "../scripts/lib/python-nominal-keys.mjs";
import {checkPythonNominalControl} from "../scripts/lib/python-nominal-control.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-nominal-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-nominal-installs.json",import.meta.url));
test("both exact full nominal wheels and all installed/boundary/relocation results qualify exactly two Python input positions",()=>{
	const expected=["python/subtype/ordinary-source/parameter","python/subtype/reviewed-ir/parameter"];assert.deepEqual(installedPythonNominalCases(original,raw,new Set()),expected);assert.throws(()=>installedPythonNominalCases(original,raw,new Set(expected)));assert.throws(()=>installedPythonNominalCases(original,raw,new Set([expected[1]])));assert.throws(()=>installedPythonNominalCases(original,original,new Set()));assert.throws(()=>installedPythonNominalCases(original,Buffer.concat([raw,Buffer.from("\n")]),new Set()));assert.throws(()=>installedPythonNominalCases(raw,original,new Set()));const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));const captures=Object.values(r.records).flatMap(v=>v.captures);assert.equal(captures.length,4);assert.equal(new Set(captures.flatMap(c=>[c.author,c.output])).size,8);for(const row of Object.values(r.records))
	{assert.equal(Object.keys(row.opened.facts.libraries).length,4);assert.equal(row.stock.floors.length,2);for(const f of row.stock.floors)assert.deepEqual(f.observations.installed,f.observations.relocated);}
});
const mutations={
	"historical product credit": r=>{r.product=JSON.parse(original).product;}
	, "unrelated producer": r=>{r.verifier="0".repeat(40);}
	, "unrelated hosted job": r=>{r.provenance.hosted.job=1;}
	, "wrong original upload": r=>{r.provenance.uploads.reviewed.id=r.provenance.uploads.ordinary.id;}
	, "forged ordered log": r=>{r.provenance.log="0".repeat(64);}
	, "forged comparison": r=>{r.provenance.comparison="0".repeat(64);}
	, "missing author": r=>{delete r.records.reviewed;}
	, "missing second cold build": r=>{r.records.reviewed.captures.pop();}
	, "reused compiler root": r=>{r.records.reviewed.captures[0].author=r.records.ordinary.captures[0].author;}
	, "source/output alias": r=>{r.records.ordinary.captures[1].output=r.records.ordinary.captures[1].author;}
	, "enabled compiler cache": r=>{r.records.reviewed.captures[0].cache.policy="read-write";}
	, "wrong compiler target": r=>{r.records.ordinary.captures[0].targets=["cargo"];}
	, "manufactured dependency snapshot": r=>{r.records.reviewed.captures[1].lakeMode="invented-snapshot";}
	, "changed full compiled data": r=>{r.records.ordinary.data="0".repeat(64);}
	, "changed full model": r=>{r.records.reviewed.captures[0].model="0".repeat(64);}
	, "changed actual return manifest": r=>{r.records.ordinary.captures[1].manifest="0".repeat(64);}
	, "changed original reviewed input": r=>{r.records.reviewed.captures[1].review="0".repeat(64);}
	, "changed source tree": r=>{r.records.ordinary.captures[0].tree="0".repeat(64);}
	, "changed complete source inventory": r=>{r.sources.tree="0".repeat(64);}
	, "changed original caller": r=>{r.sources.caller="0".repeat(64);}
	, "wrong wheel": r=>{r.records.ordinary.captures[0].archive.sha256="0".repeat(64);}
	, "missing public stub": r=>{const files=r.records.reviewed.opened.files;assert.ok(Object.hasOwn(files,"lean_nominalprimitivesubtypes/__init__.pyi"));delete files["lean_nominalprimitivesubtypes/__init__.pyi"];}
	, "missing embedded native provider": r=>{const libs=r.records.ordinary.opened.facts.libraries;assert.ok(Object.hasOwn(libs,"libleanshared.so"));delete libs["libleanshared.so"];}
	, "manual runtime request": r=>{r.records.ordinary.stock.floors[0].requested.push("lean-bridge-host-runtime");}
	, "unwanted dependency": r=>{r.records.reviewed.stock.floors[1].selected.push(r.records.reviewed.stock.floors[1].selected[0]);}
	, "missing interpreter floor": r=>{r.records.ordinary.stock.floors.pop();}
	, "substituted interpreter binary": r=>{r.records.reviewed.stock.floors[1].python="0".repeat(64);}
	, "missing original public caller": r=>{delete r.records.ordinary.stock.floors[0].observations.installed.consumer;}
	, "missing relocated boundary caller": r=>{delete r.records.reviewed.stock.floors[1].observations.relocated.boundary;}
	, "unmeasured source-entry claim": r=>{r.records.ordinary.sourceEntry=true;}
	, "changed original public checks": r=>{r.records.reviewed.stock.floors[0].observations.installed.consumer.observed.checks.checks=1;}
	, "lost strict constructor policy": r=>{r.records.ordinary.stock.floors[1].observations.relocated.boundary.observed.checks.constructor_refusals=1;}
	, "lost typed-input refusals": r=>{r.records.reviewed.stock.floors[0].observations.installed.boundary.observed.checks.typed_refusals=19;}
	, "lost conversion budget": r=>{r.records.ordinary.stock.floors[0].observations.relocated.boundary.observed.checks.budget_refusals=0;}
	, "lost copy isolation": r=>{r.records.reviewed.stock.floors[1].observations.installed.boundary.observed.checks.aliased_inputs_unchanged=false;}
	, "lost recovery": r=>{r.records.ordinary.stock.floors[0].observations.relocated.boundary.observed.checks.recoveries=0;}
	, "invented mapped libpython": r=>{const row=r.records.reviewed.stock.floors[1];row.observations.relocated.consumer.observed.pythonLibrary=row.pythonLibrary;}
	, "wrong actual running executable": r=>{r.records.ordinary.stock.floors[1].observations.installed.consumer.observed.python="0".repeat(64);}
	, "wrong provider bytes": r=>{const libs=r.records.reviewed.stock.floors[0].observations.relocated.consumer.observed.libraries;assert.ok(Object.hasOwn(libs,"lean_nominalprimitivesubtypes/native/linux-x64/libleanshared.so"));libs["lean_nominalprimitivesubtypes/native/linux-x64/libleanshared.so"]="0".repeat(64);}
	, "altered installed RECORD": r=>{const files=r.records.ordinary.stock.floors[0].files;assert.ok(Object.hasOwn(files,"nominalprimitivesubtypes-1.0.0.dist-info/RECORD"));files["nominalprimitivesubtypes-1.0.0.dist-info/RECORD"].sha256="0".repeat(64);}
	, "extra installed adapter": r=>{r.records.reviewed.stock.floors[1].files["manual-adapter.py"]={bytes: 0,sha256: "0".repeat(64)};}
	, "retained author source": r=>{r.records.ordinary.stock.floors[0].sourceRemoved=false;}
	, "unrelated guest": r=>{r.records.reviewed.stock.image="sha256:"+"0".repeat(64);}
};
for(const [name,mutate] of Object.entries(mutations))test("full installed Python nominal acceptance refuses "+name,()=>{
	const r=JSON.parse(raw);mutate(r);assert.throws(()=>pythonNominalCases(JSON.parse(original),r,new Set()));
});
const controlMutations={
	"changed original metadata": r=>{r.records.ordinary.data="0".repeat(64);}
	, "result-only substituted for input API": r=>{r.records.reviewed.original.mode="result-only";}
	, "unobserved constructor/source dispatch": r=>{r.records.ordinary.original.dispatchObserved=true;}
	, "changed original archive": r=>{r.records.reviewed.opened.facts.archive.sha256="0".repeat(64);}
	, "missing original complete inventory": r=>{r.records.ordinary.opened.files={};}
	, "missing original relocation": r=>{delete r.records.reviewed.stock.floors[1].observations.relocated;}
};
for(const [name,mutate] of Object.entries(controlMutations))test("full Python nominal stock controls refuse "+name,()=>{
	const r=JSON.parse(original);mutate(r);assert.throws(()=>checkPythonNominalControl(r));
});

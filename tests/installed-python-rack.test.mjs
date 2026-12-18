/** @file Installed Python Rack fields require both ABI floors, independent reviews, clean shutdown and complete field lifetimes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedPythonRackCases,pythonRackCases} from "../scripts/lib/python-rack-keys.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-rack-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-rack-installs.json",import.meta.url));
test("eight cold Rack builds, two fresh semantic refusals and all ABI/relocation installs qualify exactly two Python field cases",()=>{
	const expected=["python/host-object/ordinary-source/field","python/host-object/reviewed-ir/field"];assert.deepEqual(installedPythonRackCases(original,raw,new Set()),expected);assert.throws(()=>installedPythonRackCases(original,raw,new Set(expected)));assert.throws(()=>installedPythonRackCases(original,raw,new Set([expected[1]])));assert.throws(()=>installedPythonRackCases(original,original,new Set()));assert.throws(()=>installedPythonRackCases(original,Buffer.concat([raw,Buffer.from("\n")]),new Set()));assert.throws(()=>installedPythonRackCases(raw,original,new Set()));const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));const abis=Object.values(r.records).flatMap(v=>Object.values(v.abis)),trials=abis.flatMap(v=>v.trials),refusals=Object.values(r.records.reviewed.abis).map(v=>v.group.refusal);assert.equal(trials.length,8);assert.equal(refusals.length,2);assert.equal(new Set([...trials.map(t=>t.capture),...refusals].flatMap(c=>[c.author,c.output])).size,20);assert.notDeepEqual(r.records.ordinary.abis["311"].data.ir,r.records.reviewed.abis["311"].data.ir);
});
const mutations={
	"original-product credit": r=>{r.product=JSON.parse(original).product;}
	, "wrong producer": r=>{r.verifier="0".repeat(40);}
	, "unrelated job": r=>{r.provenance.hosted.job=1;}
	, "unrelated upload": r=>{r.provenance.uploads["312-reviewed"].id=r.provenance.uploads["311-ordinary"].id;}
	, "forged runner log": r=>{r.provenance.log="0".repeat(64);}
	, "forged comparison": r=>{r.provenance.comparison="0".repeat(64);}
	, "missing author": r=>{delete r.records.reviewed;}
	, "missing second ABI": r=>{delete r.records.ordinary.abis["312"];}
	, "missing independent cold build": r=>{r.records.reviewed.abis["312"].trials.pop();}
	, "reused author root across ABIs": r=>{r.records.reviewed.abis["312"].trials[0].capture.author=r.records.ordinary.abis["311"].trials[0].capture.author;}
	, "reused output root across authors": r=>{r.records.reviewed.abis["311"].trials[0].capture.output=r.records.ordinary.abis["311"].trials[0].capture.output;}
	, "enabled compiler cache": r=>{r.records.reviewed.abis["311"].trials[0].capture.cache.policy="read-write";}
	, "wrong actual target": r=>{r.records.ordinary.abis["312"].trials[1].capture.targets=["cargo"];}
	, "wrong selected Python": r=>{r.records.ordinary.abis["311"].trials[1].capture.python.version="Python 3.12.16";}
	, "substituted Python executable": r=>{r.records.reviewed.abis["312"].trials[1].capture.python.sha256="0".repeat(64);}
	, "invented Lake snapshot": r=>{r.records.reviewed.abis["311"].trials[1].capture.snapshot="0".repeat(64);}
	, "missing actual Lake resolution": r=>{delete r.records.ordinary.abis["312"].trials[1].data.elaboration.lake.resolution;}
	, "wrong native compiler profile": r=>{r.records.reviewed.abis["312"].data.manifest.profile="native-python-task-v1";}
	, "substituted independent review": r=>{r.records.reviewed.abis["311"].data.ir=r.records.ordinary.abis["311"].data.ir;}
	, "changed field layout": r=>{r.records.reviewed.abis["312"].data.ir.types.find(t=>t.id==="lean:Workshop.Rack").fields.reverse();}
	, "changed imported nominal Box": r=>{r.records.ordinary.abis["311"].data.ir.types.find(t=>t.id==="host:meter.Box").host.targets=["ruby"];}
	, "lost argument borrow": r=>{r.records.reviewed.abis["311"].data.ir.declarations.find(d=>d.name==="reorder").parameters[0].ownership="copy";}
	, "lost result lease": r=>{r.records.ordinary.abis["312"].data.ir.declarations.find(d=>d.name==="reorder").result.ownership="copy";}
	, "changed host import source": r=>{r.records.reviewed.abis["312"].data.importsSource="0".repeat(64);}
	, "changed original caller": r=>{r.sources["tests/fixtures/python-host-record/consumer.py"]="0".repeat(64);}
	, "missing dependency": r=>{r.records.ordinary.abis["311"].data.receipt.packages.find(p=>p.role==="component").requires=[];}
	, "missing host-import payload": r=>{const files=r.records.reviewed.abis["312"].opened.files.component;assert.ok(Object.hasOwn(files,"lean_meter/host-imports.json"));delete files["lean_meter/host-imports.json"];}
	, "manual shared-runtime request": r=>{r.records.ordinary.stock.floors[0].requested.push("lean-bridge-host-runtime");}
	, "wrong ABI selected": r=>{r.records.reviewed.stock.floors[1].selected[0]=r.records.reviewed.stock.floors[0].selected[0];}
	, "missing automatic runtime selection": r=>{r.records.ordinary.stock.floors[0].selected.pop();}
	, "changed runtime wheel": r=>{r.records.reviewed.stock.floors[1].selected[1].sha256="0".repeat(64);}
	, "missing original program": r=>{delete r.records.ordinary.stock.floors[0].observations.installed.consumer;}
	, "missing relocated boundary program": r=>{delete r.records.reviewed.stock.floors[1].observations.relocated.boundary;}
	, "changed original output": r=>{r.records.ordinary.stock.floors[0].observations.relocated.consumer.stdout="{}\n";}
	, "lost final-owner release": r=>{r.records.reviewed.stock.floors[1].observations.installed.consumer.observed.checks.retained_freed=false;}
	, "lost conversion rollback": r=>{r.records.ordinary.stock.floors[0].observations.relocated.boundary.observed.checks.rollback_freed=false;}
	, "changed exception identity": r=>{r.records.reviewed.stock.floors[1].observations.installed.boundary.observed.checks.exception_identity=false;}
	, "changed UInt32 wrap": r=>{r.records.ordinary.stock.floors[1].observations.relocated.boundary.observed.checks.wrapped_offset=4294967298;}
	, "unexpected callback reads": r=>{r.records.reviewed.stock.floors[0].observations.installed.boundary.observed.checks.reads=[6,0];}
	, "wrong loaded native provider": r=>{const libraries=r.records.ordinary.stock.floors[0].observations.relocated.consumer.observed.libraries;assert.ok(Object.hasOwn(libraries,"lean_bridge_host_runtime/lib/libleanshared.so"));libraries["lean_bridge_host_runtime/lib/libleanshared.so"]="0".repeat(64);}
	, "different mapped host interpreter": r=>{r.records.reviewed.stock.floors[1].observations.relocated.boundary.observed.pythonLibrary="0".repeat(64);}
	, "altered pip RECORD": r=>{const files=r.records.reviewed.stock.floors[0].files;assert.ok(Object.hasOwn(files,"lean_meter-2.0.1.dist-info/RECORD"));files["lean_meter-2.0.1.dist-info/RECORD"].sha256="0".repeat(64);}
	, "extra installed adapter": r=>{r.records.ordinary.stock.floors[1].files["manual-adapter.py"]={bytes: 0,sha256: "0".repeat(64)};}
	, "missing source removal": r=>{r.records.ordinary.stock.floors[0].sourceRemoved=false;}
	, "unrelated stock image": r=>{r.records.reviewed.stock.image="sha256:"+"0".repeat(64);}
};
for(const [name,mutate] of Object.entries(mutations))test("repaired Python Rack acceptance rejects "+name,()=>{
	const r=JSON.parse(raw);mutate(r);assert.throws(()=>pythonRackCases(JSON.parse(original),r,new Set()));
});
const refusalMutations={
	"missing compiled refusal": r=>{r.records.reviewed.abis["311"].group.refusal=null;}
	, "wrong reordered review": r=>{r.records.reviewed.abis["312"].group.refusal.review="0".repeat(64);}
	, "stale source snapshot": r=>{const row=r.records.reviewed.abis["311"];row.group.refusal.snapshot=row.trials[0].capture.snapshot;}
	, "stale author tree": r=>{const row=r.records.reviewed.abis["312"];row.group.refusal.tree=row.trials[0].capture.tree;}
	, "nonsemantic refusal": r=>{r.records.reviewed.abis["311"].group.refusal.error.code="stale-source-snapshot";}
	, "release emitted by rejected review": r=>{r.records.reviewed.abis["312"].group.refusal.noRelease=false;}
	, "reused refusal output": r=>{const row=r.records.reviewed.abis["311"];row.group.refusal.output=row.trials[0].capture.output;}
	, "wrong refusal interpreter": r=>{r.records.reviewed.abis["312"].group.refusal.python=r.records.reviewed.abis["311"].group.refusal.python;}
};
for(const [name,mutate] of Object.entries(refusalMutations))test("Rack acceptance rejects "+name,()=>{
	const r=JSON.parse(raw);mutate(r);assert.throws(()=>pythonRackCases(JSON.parse(original),r,new Set()));
});

/** @file Both Python ABI floors and both source-free author routes are mandatory before granting two IO signatures. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedPythonJournalCases,pythonJournalCases} from "../scripts/lib/python-journal-keys.mjs";
const original=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-journal-control.json",import.meta.url)),raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-journal-installs.json",import.meta.url));
test("eight real cold builds, both ABI pip resolutions and all relocated callers qualify only two Python IO signatures",()=>{
	const expected=["python/io/ordinary-source/signature","python/io/reviewed-ir/signature"];assert.deepEqual(installedPythonJournalCases(original,raw,new Set()),expected);assert.throws(()=>installedPythonJournalCases(original,raw,new Set(expected)));assert.throws(()=>installedPythonJournalCases(original,raw,new Set([expected[1]])));assert.throws(()=>installedPythonJournalCases(original,original,new Set()));assert.throws(()=>installedPythonJournalCases(original,Buffer.concat([raw,Buffer.from("\n")]),new Set()));assert.throws(()=>installedPythonJournalCases(raw,original,new Set()));const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),"a36afb5a1a19007366a3ae8cc15b8d1415d54f5dba687cda9a1b13e273661680");const trials=Object.values(r.records).flatMap(v=>Object.values(v.abis).flatMap(v=>v.trials));assert.equal(trials.length,8);assert.equal(new Set(trials.flatMap(t=>[t.capture.author,t.capture.output])).size,16);
});
const mutations={
	"original-product credit": r=>{r.product=JSON.parse(original).product;}
	, "wrong producer": r=>{r.verifier="0".repeat(40);}
	, "unrelated job": r=>{r.provenance.hosted.job=1;}
	, "unrelated original upload": r=>{r.provenance.uploads["312-reviewed"].id=r.provenance.uploads["311-ordinary"].id;}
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
	, "changed independent review": r=>{r.records.reviewed.abis["311"].data.ir.declarations.pop();}
	, "changed original caller": r=>{r.sources["tests/fixtures/native-sync-io-clients/consumer.py"]="0".repeat(64);}
	, "missing dependency": r=>{r.records.ordinary.abis["311"].data.receipt.packages.find(p=>p.role==="component").requires=[];}
	, "changed complete wheel inventory": r=>{delete r.records.reviewed.abis["312"].opened.files.component["lean_journal/host_types.py"];}
	, "manual shared-runtime request": r=>{r.records.ordinary.stock.floors[0].requested.push("lean-bridge-host-runtime");}
	, "wrong ABI selected": r=>{r.records.reviewed.stock.floors[1].selected[0]=r.records.reviewed.stock.floors[0].selected[0];}
	, "missing automatic runtime selection": r=>{r.records.ordinary.stock.floors[0].selected.pop();}
	, "changed runtime wheel": r=>{r.records.reviewed.stock.floors[1].selected[1].sha256="0".repeat(64);}
	, "missing original program": r=>{delete r.records.ordinary.stock.floors[0].observations.installed.original;}
	, "missing relocated boundary program": r=>{delete r.records.reviewed.stock.floors[1].observations.relocated.boundary;}
	, "changed error/state results": r=>{r.records.ordinary.stock.floors[0].observations.relocated.boundary.stdout="{}\n";}
	, "incomplete finalization": r=>{r.records.reviewed.stock.floors[1].observations.installed.original.state="open";}
	, "wrong loaded native provider": r=>{r.records.ordinary.stock.floors[0].observations.relocated.original.observed.libraries["lean_bridge_host_runtime/lib/libleanshared.so"]="0".repeat(64);}
	, "different mapped host interpreter": r=>{r.records.reviewed.stock.floors[1].observations.relocated.boundary.observed.pythonLibrary="0".repeat(64);}
	, "altered pip RECORD": r=>{r.records.reviewed.stock.floors[0].files["lean_journal-1.0.0.dist-info/RECORD"].sha256="0".repeat(64);}
	, "extra installed adapter": r=>{r.records.ordinary.stock.floors[1].files["manual-adapter.py"]={bytes: 0,sha256: sha256("")};}
	, "missing source removal": r=>{r.records.ordinary.stock.floors[0].sourceRemoved=false;}
	, "unrelated stock image": r=>{r.records.reviewed.stock.image="sha256:"+"0".repeat(64);}
};
for(const [name,mutate] of Object.entries(mutations))test("repaired Python IO acceptance rejects "+name,()=>{
	const r=JSON.parse(raw);mutate(r);assert.throws(()=>pythonJournalCases(JSON.parse(original),r,new Set()));
});

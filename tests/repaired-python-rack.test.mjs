/** @file Python's own Rack ownership fields require imported Box identity, independent reviews and both complete ABI controls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostPublicHash} from "../src/analyze/host-records.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {pythonRackAbis,pythonRackOriginal,pythonRackRoutes} from "../scripts/lib/python-rack-original.mjs";
import {checkPythonRackControl} from "../scripts/lib/python-rack-control.mjs";
import {checkPythonRackCapture,checkPythonRackRefusal,pythonRackPins as pins,pythonRackRefusalPins,pythonRackBuildOptions,pythonRackVersions,pythonRackSourceFiles} from "../scripts/lib/repaired-python-rack.mjs";
import {checkPythonHostFieldSites} from "../scripts/lib/candidate-python-host-fields.mjs";
import {pythonJournalInstalledFiles} from "../scripts/lib/stock-python-journal.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-rack-control.json",import.meta.url)),control=JSON.parse(raw),reviewRaw=readFileSync(new URL("./fixtures/candidate-python-rack/Rack.binding-ir.json",import.meta.url)),review=JSON.parse(reviewRaw),hash=v=>sha256(canonicalJson(v));
test("both original Rack author routes retain complete ABI installs, original object/exception identity and field lifetimes after relocation",()=>{
	assert.equal(sha256(raw),"082281df43e770ada4c88f7d1aef8100e85048a6fbf0845cff9f2b6ca9b9b1f9");assert.equal(raw.toString(),canonicalJson(control));checkPythonRackControl(control);const old=pythonRackOriginal();assert.equal(old.scope,"installed-python-host-fields");for(const abi of pythonRackAbis)for(const route of pythonRackRoutes)assert.deepEqual(control.records[route].abis[abi].original,old.floors[abi].facts[route]);
});
test("the Python-owned reviewed fields preserve compiler-owned layout, borrow/lease and imported nominal Box identity",()=>{
	assert.equal(reviewRaw.toString(),canonicalJson(review));assert.equal(sha256(reviewRaw),pins.reviewed.ir);checkPythonHostFieldSites(review);assert.notEqual(pins.ordinary.ir,pins.reviewed.ir);for(const mutate of [r=>{r.types.find(t=>t.id==="lean:Workshop.Rack").fields.reverse();},r=>{r.types.find(t=>t.id==="host:meter.Box").host.targets=["ruby"];},r=>{r.declarations.find(d=>d.name==="reorder").parameters[0].ownership="copy";},r=>{r.declarations.find(d=>d.name==="reorder").result.ownership="copy";}])
	{const bad=structuredClone(review);mutate(bad);assert.throws(()=>checkPythonHostFieldSites(bad));}
});
test("both authors retain their own exact trees, imported source bytes and real dependency snapshots",()=>{
	for(const route of pythonRackRoutes)
	{const d=control.records[route].abis["311"].data;assert.deepEqual([d.receipt.source.treeSha256,hash(d.configuration),d.importsSource,hash(d.imports),d.elaboration.lake.snapshotSha256],[pins[route].tree,pins[route].config,pins.importsSource,pins.imports,pins[route].snapshot]);}assert.notEqual(pins.ordinary.tree,pins.reviewed.tree);assert.notEqual(pins.ordinary.snapshot,pins.reviewed.snapshot);const {["verifier:boundary.py"]: boundary,["verifier:observe.py"]: observe,...sources}=control.sources;assert.deepEqual(Object.keys(sources).sort(),[...pythonRackSourceFiles].sort());assert.equal(hash(sources),pins.controlSources);for(const h of [boundary,observe])assert.match(h,/^[a-f0-9]{64}$/u);
});
test("compiler options use actual per-author snapshots, explicit ABI executables and disabled caches",()=>{
	for(const abi of pythonRackAbis)for(const route of pythonRackRoutes)
	{const p={projectRoot: "/author",lakeSnapshot: {sha256: pins[route].snapshot}},o=pythonRackBuildOptions(p,abi,route,"/release","/python/"+abi);assert.equal(o.lakeSnapshot,p.lakeSnapshot);assert.deepEqual([o.targets,o.cache,o.environment.LEAN_BRIDGE_PYTHON],[["pypi"],{policy: "off",directory: null},"/python/"+abi]);assert.throws(()=>pythonRackBuildOptions({...p,lakeSnapshot: {sha256: "0".repeat(64)}},abi,route,"/release","/python"));assert.throws(()=>pythonRackBuildOptions(p,"313",route,"/release","/python"));assert.throws(()=>pythonRackBuildOptions(p,abi,route,"/release","python"));}
});
// All invocation IDs below are explicit validation-test controls, not compiler-run evidence.
const sample=(abi,route,pass)=>{
	const data=structuredClone(control.records[route].abis[abi].data),p=data.receipt.packages.find(p=>p.role==="component"),pin=pins[route],binding=hostPublicHash(data.ir),review=route==="reviewed"?pins.reviewed.ir:null;data.manifest={schemaVersion: 1,profile: p.profile,component: data.ir.component,packages: data.receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}};const capture={product,abi,route,pass,author: sha256(abi+route+pass+"author"),output: sha256(abi+route+pass+"output"),targets: ["pypi"],cache: {policy: "off",directory: null},python: {command: sha256(abi+"path"),sha256: sha256(abi+"bytes"),version: "Python "+pythonRackVersions[abi]},tree: pin.tree,snapshot: pin.snapshot,review,importsSource: data.importsSource,config: pin.config,manifest: hash(data.manifest),binding,receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};return {capture,data};
};
const refusal=abi=>({product,abi,route: "reviewed",author: sha256(abi+"bad-author"),output: sha256(abi+"bad-output"),targets: ["pypi"],cache: {policy: "off",directory: null},python: sample(abi,"reviewed","first").capture.python,...pythonRackRefusalPins,error: {name: "CanonicalBuildError",code: "host-export-contract-mismatch",message: "Reviewed API differs from compiled host exports, effects, ownership, or import identity"},noRelease: true});
test("all eight compiler captures plus both fresh rejected-review invocations require twenty separate roots",()=>{
	const roots=new Set();for(const abi of pythonRackAbis)
	{for(const route of pythonRackRoutes)for(const pass of ["first","second"])
		{const {capture,data}=sample(abi,route,pass);checkPythonRackCapture(capture,data,roots);assert.throws(()=>checkPythonRackCapture(capture,data,roots));}const bad=refusal(abi);checkPythonRackRefusal(bad,roots);assert.throws(()=>checkPythonRackRefusal(bad,roots));}assert.equal(roots.size,20);
});
test("reordered fields require an actual new review/tree/snapshot and a semantic mismatch, not a stale-snapshot failure",()=>{
	const changed=structuredClone(review);changed.types.find(t=>t.id==="lean:Workshop.Rack").fields.reverse();assert.equal(hash(changed),pythonRackRefusalPins.review);assert.notEqual(pythonRackRefusalPins.tree,pins.reviewed.tree);assert.notEqual(pythonRackRefusalPins.snapshot,pins.reviewed.snapshot);for(const mutate of [r=>{r.snapshot=pins.reviewed.snapshot;},r=>{r.error.code="stale-source-snapshot";},r=>{r.noRelease=false;},r=>{r.author=r.output;}])
	{const bad=refusal("311");mutate(bad);assert.throws(()=>checkPythonRackRefusal(bad,new Set()));}
});
test("capture validation rejects wrong ABI, imports, caches, source snapshot or record layout",()=>{
	for(const mutate of [c=>{c.abi="312";},c=>{c.python.version="Python 3.12.16";},c=>{c.cache.policy="read-write";},c=>{c.snapshot="0".repeat(64);},(c,d)=>{d.importsSource="0".repeat(64);},(c,d)=>{d.ir.types.find(t=>t.id==="lean:Workshop.Rack").fields.reverse();},(c,d)=>{d.receipt.packages.find(p=>p.role==="component").requires=[];}])
	{const {capture,data}=sample("311","ordinary","first");mutate(capture,data);assert.throws(()=>checkPythonRackCapture(capture,data,new Set()));}
});
test("stock pip's complete rewritten RECORDs match both component and automatically installed shared-runtime namespaces",()=>{
	for(const route of pythonRackRoutes)for(const abi of pythonRackAbis)assert.deepEqual(pythonJournalInstalledFiles(control.records[route].abis[abi].opened,"lean_meter"),control.records[route].stock.floors.find(f=>f.abi===abi).files);
});
const mutations={
	"missing ABI": r=>{delete r.records.ordinary.abis["312"];}
	, "changed imported host contract": r=>{r.records.reviewed.abis["311"].data.imports.types[0].host.targets=["ruby"];}
	, "changed import source": r=>{r.records.ordinary.abis["312"].data.importsSource="0".repeat(64);}
	, "substituted independent review": r=>{r.records.ordinary.abis["311"].data.ir=r.records.reviewed.abis["311"].data.ir;}
	, "manual runtime request": r=>{r.records.ordinary.stock.floors[0].requested.push("lean-bridge-host-runtime");}
	, "wrong ABI wheel": r=>{r.records.reviewed.stock.floors[1].selected[0]=r.records.reviewed.stock.floors[0].selected[0];}
	, "lost original caller": r=>{delete r.records.ordinary.stock.floors[0].observations.installed.consumer;}
	, "lost final-owner release": r=>{r.records.reviewed.stock.floors[1].observations.relocated.consumer.observed.checks.retained_freed=false;}
	, "lost input rollback": r=>{r.records.ordinary.stock.floors[0].observations.relocated.boundary.observed.checks.rollback_freed=false;}
	, "unexpected callback side effect": r=>{r.records.reviewed.stock.floors[1].observations.installed.boundary.observed.checks.reads=[6,0];}
	, "wrong loaded provider": r=>{r.records.ordinary.stock.floors[0].observations.relocated.consumer.observed.libraries["lean_bridge_host_runtime/lib/libleanshared.so"]="0".repeat(64);}
	, "altered pip RECORD": r=>{const files=r.records.reviewed.stock.floors[0].files;assert.ok(Object.hasOwn(files,"lean_meter-2.0.1.dist-info/RECORD"));files["lean_meter-2.0.1.dist-info/RECORD"].sha256="0".repeat(64);}
	, "missing imported contract payload": r=>{const files=r.records.ordinary.abis["312"].opened.files.component;assert.ok(Object.hasOwn(files,"lean_meter/host-imports.json"));delete files["lean_meter/host-imports.json"];}
	, "substituted original upload": r=>{r.provenance.hosted.uploads["312-first"].upload=r.provenance.hosted.uploads["311-first"].upload;}
};
for(const [name,mutate] of Object.entries(mutations))test("Rack original controls refuse "+name,()=>{
	const bad=structuredClone(control);mutate(bad);assert.throws(()=>checkPythonRackControl(bad));
});

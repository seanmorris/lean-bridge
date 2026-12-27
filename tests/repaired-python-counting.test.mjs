/** @file Counting's native pull protocols and both original ABI controls are distinct from direct IO and async streams. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {pythonCountingAbis,pythonCountingOriginal,pythonCountingRoutes} from "../scripts/lib/python-counting-original.mjs";
import {checkPythonCountingControl} from "../scripts/lib/python-counting-control.mjs";
import {checkPythonCountingCapture,pythonCountingPins as pins,pythonCountingBuildOptions,pythonCountingSourceFiles,pythonCountingVersions} from "../scripts/lib/repaired-python-counting.mjs";
import {checkImmediatePythonSites} from "../scripts/lib/candidate-python-immediate.mjs";
import {pythonJournalInstalledFiles} from "../scripts/lib/stock-python-journal.mjs";
import {checkTrialBuildOrder} from "../scripts/lib/candidate-trial-origin.mjs";
import {pythonCountingOriginSpec} from "../scripts/lib/repaired-python-counting-origin.mjs";
import {checkCountingProtocolObservation,resolveCountingEffects,reconcileCountingExports} from "../scripts/lib/python-counting-protocols.mjs";
import {runCheckedStockChild} from "../scripts/lib/stock-checked-child.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-counting-control.json",import.meta.url)),control=JSON.parse(raw),reviewRaw=readFileSync(new URL("./fixtures/candidate-python-counting/Counting.binding-ir.json",import.meta.url)),review=JSON.parse(reviewRaw),hash=v=>sha256(canonicalJson(v));
test("complete Counting controls retain both independent ABI uploads, original callers and all deployed cursor executions",()=>{
	assert.equal(sha256(raw),"ee90d4b3610b30f63592498a74adea1ea7701255668bcc6c7428748dad91d76e");assert.equal(raw.toString(),canonicalJson(control));checkPythonCountingControl(control);const old=pythonCountingOriginal();assert.equal(old.scope,"installed-python-immediate");for(const abi of pythonCountingAbis)for(const route of pythonCountingRoutes)assert.deepEqual(control.records[route].abis[abi].original,old.floors[abi].facts[route]);
});
test("Python's own archived model requires BaseIO/EIO/IO immediate pulls and their configured finalizers",()=>{
	assert.equal(reviewRaw.toString(),canonicalJson(review));assert.equal(sha256(reviewRaw),pins.review);const ev=control.records.ordinary.abis["311"].data.elaboration;assert.deepEqual(Object.keys(checkImmediatePythonSites(review,ev)).sort(),["checked","numbers","units"]);for(const mutate of [r=>{r.errors=[];},r=>{r.declarations.find(d=>d.name==="checked").failure.errors=[];},r=>{r.declarations.find(d=>d.name==="numbers").resultMode="async-iterator";},r=>{r.declarations.find(d=>d.name==="units").source.extensions["lean-bridge.dev/pull-protocol"].close="Counting.finish";}])
	{const bad=structuredClone(review);mutate(bad);assert.throws(()=>checkImmediatePythonSites(bad,ev));}
});
test("Counting's complete compiler, protocol, source and caller inventory matches its independently captured immutable inputs",()=>{
	const {["verifier:boundary.py"]: boundary,["verifier:observe.py"]: observe,...sources}=control.sources;assert.deepEqual(Object.keys(sources).sort(),[...pythonCountingSourceFiles].sort());assert.equal(hash(sources),pins.sources);for(const h of [boundary,observe,...Object.values(sources)])assert.match(h,/^[a-f0-9]{64}$/u);
});
test("each author retains its exact original tree/config/snapshot while the reviewed source identity remains independent",()=>{
	for(const route of pythonCountingRoutes)
	{const d=control.records[route].abis["311"].data;assert.deepEqual([d.receipt.source.treeSha256,hash(d.configuration),d.elaboration.lake.snapshotSha256],[pins[route].tree,pins[route].config,pins[route].snapshot]);}assert.notEqual(pins.ordinary.tree,pins.reviewed.tree);assert.notEqual(pins.ordinary.config,pins.reviewed.config);assert.notEqual(pins.ordinary.snapshot,pins.reviewed.snapshot);
});
test("cold Counting options forward the actual snapshot and selected ABI executable, without caches",()=>{
	for(const abi of pythonCountingAbis)for(const route of pythonCountingRoutes)
	{const p={projectRoot: "/author",lakeSnapshot: {sha256: pins[route].snapshot}},o=pythonCountingBuildOptions(p,abi,route,"/release","/python/"+abi);assert.equal(o.lakeSnapshot,p.lakeSnapshot);assert.deepEqual([o.targets,o.cache,o.environment.LEAN_BRIDGE_PYTHON],[["pypi"],{policy: "off",directory: null},"/python/"+abi]);assert.throws(()=>pythonCountingBuildOptions({...p,lakeSnapshot: {sha256: "0".repeat(64)}},abi,route,"/release","/python"));assert.throws(()=>pythonCountingBuildOptions(p,"313",route,"/release","/python"));assert.throws(()=>pythonCountingBuildOptions(p,abi,route,"/release","python"));}
});
// Invocation IDs below are explicit validation-test controls, never evidence of compiler execution.
const sample=(abi,route,pass)=>{
	const data=structuredClone(control.records[route].abis[abi].data),p=data.receipt.packages.find(p=>p.role==="component"),pin=pins[route],binding=hashBindingIr(data.ir),review=route==="reviewed"?pins.review:null;data.manifest={schemaVersion: 1,profile: p.profile,component: data.ir.component,packages: data.receipt.packages,configurationSha256: pin.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}};const capture={product,abi,route,pass,author: sha256(abi+route+pass+"author"),output: sha256(abi+route+pass+"output"),targets: ["pypi"],cache: {policy: "off",directory: null},python: {command: sha256(abi+"path"),sha256: sha256(abi+"bytes"),version: "Python "+pythonCountingVersions[abi]},tree: pin.tree,snapshot: pin.snapshot,review,config: pin.config,manifest: hash(data.manifest),binding,receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};return {capture,data};
};
test("all eight Counting compiler captures require sixteen separate source/output roots",()=>{
	const roots=new Set();for(const abi of pythonCountingAbis)for(const route of pythonCountingRoutes)for(const pass of ["first","second"])
	{const {capture,data}=sample(abi,route,pass);checkPythonCountingCapture(capture,data,roots);assert.throws(()=>checkPythonCountingCapture(capture,data,roots));}assert.equal(roots.size,16);
});
test("capture validation rejects wrong ABI, caches, lost snapshot, runtime dependency and altered protocol",()=>{
	for(const mutate of [c=>{c.abi="312";},c=>{c.python.version="Python 3.12.16";},c=>{c.cache.policy="read-write";},c=>{c.snapshot="0".repeat(64);},(c,d)=>{d.receipt.packages.find(p=>p.role==="component").requires=[];},(c,d)=>{d.elaboration.selection.iterators=[];},c=>{c.author=c.output;}])
	{const {capture,data}=sample("311","ordinary","first");mutate(capture,data);assert.throws(()=>checkPythonCountingCapture(capture,data,new Set()));}
});
test("pip RECORD reconstruction is shared with direct IO without altering either module's installed namespace",()=>{
	for(const route of pythonCountingRoutes)for(const abi of pythonCountingAbis)assert.deepEqual(pythonJournalInstalledFiles(control.records[route].abis[abi].opened,"lean_counting"),control.records[route].stock.floors.find(f=>f.abi===abi).files);
});
const mutations={
	"missing second ABI": r=>{delete r.records.ordinary.abis["312"];}
	, "wrong ABI selection": r=>{r.records.reviewed.stock.floors[1].selected[0]=r.records.reviewed.stock.floors[0].selected[0];}
	, "manual runtime request": r=>{r.records.ordinary.stock.floors[0].requested.push("lean-bridge-host-runtime");}
	, "missing original shutdown caller": r=>{delete r.records.reviewed.stock.floors[1].observations.relocated.client;}
	, "missing original fork caller": r=>{delete r.records.ordinary.stock.floors[0].observations.installed.fork;}
	, "failed shutdown counter": r=>{r.records.ordinary.stock.floors[0].observations.relocated.client.stdout="partial\n";}
	, "child-side finalizer side effect": r=>{r.records.reviewed.stock.floors[1].observations.relocated.fork.marker="parent still owns cursor";}
	, "lost large Nat boundary": r=>{r.records.ordinary.stock.floors[0].observations.installed.boundary.stdout="{}\n";}
	, "changed original caller bytes": r=>{r.sources["tests/fixtures/python-sync-iterator/client.py"]="0".repeat(64);}
	, "wrong mapped native provider": r=>{r.records.reviewed.stock.floors[1].observations.relocated.client.observed.libraries["lean_bridge_host_runtime/lib/libleanshared.so"]="0".repeat(64);}
	, "altered pip RECORD": r=>{r.records.ordinary.stock.floors[0].files["lean_counting-1.0.0.dist-info/RECORD"].sha256="0".repeat(64);}
	, "missing closed inventory": r=>{delete r.records.reviewed.abis["312"].opened.files.component;}
	, "substituted upload": r=>{r.provenance.hosted.uploads["312-first"].upload=r.provenance.hosted.uploads["311-first"].upload;}
};
for(const [name,mutate] of Object.entries(mutations))test("Counting original controls refuse "+name,()=>{
	const bad=structuredClone(control);mutate(bad);assert.throws(()=>checkPythonCountingControl(bad));
});
test("hosted Counting authentication requires both independent builds of both authors on both interpreter floors in order",()=>{
	const s=pythonCountingOriginSpec,h=sha256("unit-test log control");assert.deepEqual(s.groups,["311-ordinary","311-reviewed","312-ordinary","312-reviewed"]);const events=s.groups.flatMap(g=>["first","second"].flatMap(pass=>[g+"/"+pass+": "+s.start,g+"/"+pass+" verified "+h]));events.push(s.finish+h);checkTrialBuildOrder(events,s.groups,s.start,s.finish);for(const bad of [events.slice(4),[...events.slice(4,8),...events.slice(0,4),...events.slice(8)],events.filter(e=>!e.startsWith("312-reviewed/second"))])assert.throws(()=>checkTrialBuildOrder(bad,s.groups,s.start,s.finish));
});
test("Counting replay recognizes only the original local reference write and preserves its evidence",()=>{
	const e=control.records.reviewed.abis["311"].data.elaboration;
	const audit=structuredClone(e.metadata.nativeEffectAudit);
	resolveCountingEffects(e.selection,audit);
	assert.deepEqual(audit,e.metadata.nativeEffectAudit);
	const write=audit.roots.flatMap(root=>root.leaves).find(leaf=>leaf.symbol==="lean_st_ref_set");
	write.module="Std.Shadow";
	assert.throws(()=>resolveCountingEffects(e.selection,audit),assert.AssertionError);
});
test("protocol observation validation checks actual effect-audit semantics, stale review and compiler/source identity",()=>{
	// This is an explicit validation-test control, not a recorded hosted Lean invocation.
	const d=control.records.reviewed.abis["311"].data,e=d.elaboration,changed=field=>({...e.selection,iterators: e.selection.iterators.map(s=>s.open==="Counting.numbers"?{...s,...field}:s)}),ungranted={...changed({close: "Counting.writes"}),nativeEffects: []},errorOf=fn=>{try
	{fn();}catch(x)
	{return {name: x.name,message: x.message};}assert.fail("expected refusal");},refused=errorOf(()=>resolveCountingEffects(ungranted,e.metadata.nativeEffectAudit)),{phases}=resolveCountingEffects({...ungranted,nativeEffects: ["filesystem"]},e.metadata.nativeEffectAudit),stale=structuredClone(d.ir);stale.declarations.find(d=>d.source.declaration==="Counting.numbers").source.extensions["lean-bridge.dev/pull-protocol"].next="Counting.threaded";const r={lean: e.lake.resolution.leanCompilerSha256,source: "73520a9340c6ed7e0e2b052616b6044068ddedd91461af71c9e04ec06817e2b5",version: "Lean 4.32.2 commit f3b06c705e6c85f5314019d5d3baab0fec5b580c",threaded: {selection: hash(changed({next: "Counting.threaded"})),status: 1,stdout: "",stderr: "unit-test diagnostic: immediate Option, not a Task"},effects: {selection: hash(ungranted),metadata: e.metadata,refused,granted: Object.fromEntries(phases)},stale: {review: hash(stale),refused: errorOf(()=>reconcileCountingExports({ir: null,selection: e.selection,metadata: e.metadata,component: d.ir.component,review: {source: canonicalJson(stale)}}))}};checkCountingProtocolObservation(r,e,d.ir);for(const mutate of [x=>{x.version="Lean 4.32.2 commit "+"0".repeat(40);},x=>{x.lean="0".repeat(64);},x=>{x.source="0".repeat(64);},x=>{x.threaded.status=0;},x=>{x.threaded.stderr="unrelated failure";},x=>{x.effects.refused={name: "Error",message: "different"};},x=>{x.effects.granted={};},x=>{x.stale.review="0".repeat(64);}])
	{const bad=structuredClone(r);mutate(bad);assert.throws(()=>checkCountingProtocolObservation(bad,e,d.ir));}
});
test("the stock caller runner refuses successful exits with hidden shutdown diagnostics as well as failed exits",()=>{
	assert.equal(runCheckedStockChild(process.execPath,["-e",'process.stdout.write("ok")'],process.cwd(),{}),"ok");assert.throws(()=>runCheckedStockChild(process.execPath,["-e",'process.stderr.write("ignored shutdown failure");process.exitCode=0'],process.cwd(),{}),/stock application emitted stderr/u);assert.throws(()=>runCheckedStockChild(process.execPath,["-e","process.exitCode=1"],process.cwd(),{}));
});

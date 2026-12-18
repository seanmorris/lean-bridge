/** @file Test original wheel controls and compiler capture guards without claiming repaired installed acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {pythonJournalAbis,pythonJournalOriginal,pythonJournalRoutes} from "../scripts/lib/python-journal-original.mjs";
import {checkPythonJournalControl} from "../scripts/lib/python-journal-control.mjs";
import {checkPythonJournalCapture,pythonJournalAuthorPins as pins,pythonJournalBuildOptions,pythonJournalVersions} from "../scripts/lib/repaired-python-journal.mjs";
import {pythonJournalInstalledFiles} from "../scripts/lib/stock-python-journal.mjs";
import {checkJournalSites} from "../scripts/lib/rust-journal-contract.mjs";
import {checkTrialBuildOrder} from "../scripts/lib/candidate-trial-origin.mjs";
import {checkPythonJournalSetupSteps,pythonJournalOriginSpec as originSpec} from "../scripts/lib/repaired-python-journal-origin.mjs";
import {runCheckedStockChild} from "../scripts/lib/stock-checked-child.mjs";
import {checkJournalPublicStderr} from "../scripts/lib/stock-python-journal-process.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/python-journal-control.json",import.meta.url)),control=JSON.parse(raw),reviewRaw=readFileSync(new URL("./fixtures/candidate-python-journal/Journal.binding-ir.json",import.meta.url)),review=JSON.parse(reviewRaw),hash=v=>sha256(canonicalJson(v));
test("both independently authenticated Python IO lanes retain complete ordinary/reviewed controls",()=>{
	assert.equal(sha256(raw),"04026e5c017009469b60f53be72ea248f94f01ede5e28934f1db0e579865e4a3");assert.equal(raw.toString(),canonicalJson(control));checkPythonJournalControl(control);for(const abi of pythonJournalAbis)
	{
		const original=pythonJournalOriginal(abi);assert.equal(original.hosted.conclusion,"failure");assert.equal(original.suite,"journal-python"+abi);for(const route of pythonJournalRoutes)
		{assert.equal(original.routes.find(r=>r.route===route).sourceTree,pins[route].tree);assert.equal(control.records[route].abis[abi].data.receipt.source.treeSha256,pins[route].tree);}
	}
});
test("Python's own archived public model keeps BaseIO, filesystem IO, throwing EIO and returned Result distinct",()=>{
	assert.equal(reviewRaw.toString(),canonicalJson(review));assert.equal(sha256(reviewRaw),pins.review);checkJournalSites(review);for(const mutate of [r=>{r.declarations.find(d=>d.name==="read").failure.errors=[];},r=>{r.declarations.find(d=>d.name==="choose").resultMode="promise";},r=>{r.declarations.find(d=>d.name==="store").capabilities=[];},r=>{r.errors.find(e=>e.id==="error:EIO.Journal.choose").payload={kind: "primitive",name: "string"};}])
	{const bad=structuredClone(review);mutate(bad);assert.throws(()=>checkJournalSites(bad));}
});
test("source bytes and semantic configuration have separate identities",()=>{
	const config=readFileSync(new URL("./fixtures/native-sync-io/lean-bridge.exports.json",import.meta.url));assert.equal(sha256(config),pins.configurationSource);assert.equal(hash(JSON.parse(config)),pins.config);assert.notEqual(pins.config,pins.configurationSource);
});
test("Python compiler options forward the selected interpreter and actual dependency snapshot, with caches off",()=>{
	for(const abi of pythonJournalAbis)for(const route of pythonJournalRoutes)
	{
		const p={projectRoot: "/author",lakeSnapshot: {sha256: pins[route].snapshot}},o=pythonJournalBuildOptions(p,abi,route,"/release","/python/"+abi);assert.equal(o.lakeSnapshot,p.lakeSnapshot);assert.deepEqual([o.projectRoot,o.outputRoot,o.targets,o.cache,o.environment.LEAN_BRIDGE_PYTHON],["/author","/release",["pypi"],{policy: "off",directory: null},"/python/"+abi]);assert.throws(()=>pythonJournalBuildOptions({...p,lakeSnapshot: {sha256: "0".repeat(64)}},abi,route,"/release","/python"));assert.throws(()=>pythonJournalBuildOptions(p,abi,route,"/release","python"));assert.throws(()=>pythonJournalBuildOptions(p,"313",route,"/release","/python"));
	}
});
// Invocation IDs below are explicit unit-test controls, not evidence of a compiler run.
const sampleCapture=(abi,route,pass)=>{
	const data=structuredClone(control.records[route].abis[abi].data),p=data.receipt.packages.find(p=>p.role==="component"),binding=hashBindingIr(data.ir),pin=pins[route],review=route==="reviewed"?pins.review:null;data.manifest={schemaVersion: 1,profile: p.profile,component: data.ir.component,packages: data.receipt.packages,configurationSha256: pins.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}};const capture={product,abi,route,pass,author: sha256(abi+route+pass+"author"),output: sha256(abi+route+pass+"output"),targets: ["pypi"],cache: {policy: "off",directory: null},python: {command: sha256("interpreter-path"+abi),sha256: sha256("interpreter-bytes"+abi),version: "Python "+pythonJournalVersions[abi]},tree: pin.tree,snapshot: pin.snapshot,review,config: pins.config,configurationSource: pins.configurationSource,manifest: hash(data.manifest),binding,receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};return {data,capture};
};
test("all eight capture records require sixteen non-overlapping author/output roots",()=>{
	const roots=new Set();for(const abi of pythonJournalAbis)for(const route of pythonJournalRoutes)for(const pass of ["first","second"])
	{const {capture,data}=sampleCapture(abi,route,pass);checkPythonJournalCapture(capture,data,roots);assert.throws(()=>checkPythonJournalCapture(capture,data,roots));}assert.equal(roots.size,16);
});
test("capture validation rejects an ABI substitution, lost snapshot, missing dependency or changed effect contract",()=>{
	for(const mutate of [(c)=>{c.abi="312";},(c)=>{c.python.version="Python 3.12.16";},(c)=>{c.snapshot="0".repeat(64);},(c)=>{c.cache.policy="read-write";},(c,d)=>{d.receipt.packages.find(p=>p.role==="component").requires=[];},(c,d)=>{d.elaboration.selection.synchronousIO=false;},(c,d)=>{d.ir.declarations[0].resultMode="promise";},(c)=>{c.author=c.output;}])
	{const {capture,data}=sampleCapture("311","ordinary","first");mutate(capture,data);assert.throws(()=>checkPythonJournalCapture(capture,data,new Set()));}
});
test("both ABIs must resolve only the public application name and its automatic runtime dependency",()=>{
	for(const route of pythonJournalRoutes)
	{
		const s=control.records[route].stock;assert.equal(s.archives.length,3);assert.deepEqual(s.floors.map(f=>f.abi),pythonJournalAbis);for(const f of s.floors)
		{assert.deepEqual(f.requested,["lean-journal==1.0.0"]);assert.deepEqual(f.selected.map(p=>[p.name,p.requested]),[["lean-journal",true],["lean-bridge-host-runtime",false]]);assert.deepEqual(f.files,pythonJournalInstalledFiles(control.records[route].abis[f.abi].opened));assert.deepEqual(f.observations.installed,f.observations.relocated);}
	}
});
const mutations={
	"missing second ABI": r=>{delete r.records.ordinary.abis["312"];}
	, "wrong ABI wheel": r=>{r.records.ordinary.stock.floors[1].selected[0]=r.records.ordinary.stock.floors[0].selected[0];}
	, "manual runtime dependency": r=>{r.records.ordinary.stock.floors[0].requested.push("lean-bridge-host-runtime");}
	, "only one placement": r=>{delete r.records.reviewed.stock.floors[1].observations.relocated;}
	, "different original caller": r=>{r.sources["tests/fixtures/native-sync-io-clients/consumer.py"]="0".repeat(64);}
	, "altered RECORD": r=>{r.records.ordinary.stock.floors[0].files["lean_journal-1.0.0.dist-info/RECORD"].sha256="0".repeat(64);}
	, "unexpected installed file": r=>{r.records.reviewed.stock.floors[1].files["manual-adapter.py"]={bytes: 0,sha256: sha256("")};}
	, "archive ABI inventory removed": r=>{delete r.records.reviewed.abis["312"].opened.files.component;}
	, "wrong observed provider": r=>{r.records.ordinary.stock.floors[0].observations.relocated.original.observed.libraries["lean_bridge_host_runtime/lib/libleanshared.so"]="0".repeat(64);}
	, "changed Python library": r=>{r.records.ordinary.stock.floors[0].pythonLibrary="0".repeat(64);}
	, "different IO result": r=>{r.records.reviewed.stock.floors[1].observations.relocated.boundary.state="open";}
	, "nonempty original output": r=>{r.records.ordinary.stock.floors[0].observations.installed.original.stdout="partial\n";}
	, "missing source removal": r=>{r.records.reviewed.stock.floors[1].sourceRemoved=false;}
	, "unrelated failed upload": r=>{r.provenance.origins["311"].hosted.upload=r.provenance.origins["312"].hosted.upload;}
};
for(const [name,mutate] of Object.entries(mutations))test("Python IO original controls refuse "+name,()=>{
	const r=structuredClone(control);mutate(r);assert.throws(()=>checkPythonJournalControl(r));
});
test("hosted authentication requires all eight ordered builds, four groups, and both identically named ABI setup actions",()=>{
	assert.deepEqual(originSpec.groups,["311-ordinary","311-reviewed","312-ordinary","312-reviewed"]);const h=sha256("unit-test log control"),events=originSpec.groups.flatMap(g=>["first","second"].flatMap(pass=>[g+"/"+pass+": "+originSpec.start,g+"/"+pass+" verified "+h]));events.push(originSpec.finish+h);checkTrialBuildOrder(events,originSpec.groups,originSpec.start,originSpec.finish);for(const bad of [events.slice(4),[...events.slice(4,8),...events.slice(0,4),...events.slice(8)],events.filter(e=>!e.startsWith("312-reviewed/second"))])assert.throws(()=>checkTrialBuildOrder(bad,originSpec.groups,originSpec.start,originSpec.finish));const setup=()=>({name: "Run actions/setup-python@v6",status: "completed",conclusion: "success"});checkPythonJournalSetupSteps([setup(),setup()]);for(const bad of [[setup()],[setup(),setup(),setup()],[setup(),{...setup(),conclusion: "failure"}]])assert.throws(()=>checkPythonJournalSetupSteps(bad));
});
test("Journal public callers refuse shutdown diagnostics even when the interpreter exits zero",()=>{
	const worker=readFileSync(new URL("../scripts/stock-python-journal-host.mjs",import.meta.url),"utf8");assert.ok(worker.includes('stdout=runCheckedJournalChild(python,["-S","-B"'));assert.equal(runCheckedStockChild(process.execPath,["-e",'process.stdout.write("clean")'],process.cwd(),{}),"clean");assert.throws(()=>runCheckedStockChild(process.execPath,["-e",'process.stderr.write("Exception ignored in atexit callback");process.exitCode=0'],process.cwd(),{}),/stock application emitted stderr/u);
});
test("only the frozen original CPython 3.12 fork warning may accompany successful Journal execution",()=>{
	const original=readFileSync(new URL("./fixtures/native-sync-io-clients/consumer.py",import.meta.url));assert.equal(sha256(original),"24e2400c59d7f1f9f0b1f22f74a087a75369796f6aab57c8f7f005a4b81a9d0b");assert.equal(original.toString().split("\n")[78],"child = os.fork()");
	const context={abi: "312",id: "original",program: "/installed/original.py",pid: 23},expected=context.program+":79: DeprecationWarning: This process (pid=23) is multi-threaded, use of fork() may lead to deadlocks in the child.\n  child = os.fork()\n";checkJournalPublicStderr(expected,context);checkJournalPublicStderr("",context);for(const bad of [expected+"Exception ignored in atexit callback\n",expected+expected,expected.replace("pid=23","pid=24"),expected.replace(":79:",":80:"),"Exception ignored in atexit callback\n",expected.replace("original.py","boundary.py")])assert.throws(()=>checkJournalPublicStderr(bad,context));for(const c of [{...context,abi: "311"},{...context,id: "boundary"}])assert.throws(()=>checkJournalPublicStderr(expected,c));
});

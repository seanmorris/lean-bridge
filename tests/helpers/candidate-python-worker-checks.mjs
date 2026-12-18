/** @file Refuse wrong interpreter floors, partial wheel trials, missing callers and different runtime dependencies. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {expectedPythonWorkerSites,pythonWorkerInputs,pythonWorkerRoutes} from "../../scripts/lib/candidate-python-worker-packages.mjs";
import {pythonWorkerBehavior} from "../../scripts/lib/candidate-python-worker-client.mjs";
import {checkPythonWorkerTrials,pythonWorkerInstalled,pythonWorkerTap} from "../../scripts/lib/candidate-python-worker-trials.mjs";
import {checkTrialBuildOrder} from "../../scripts/lib/candidate-trial-origin.mjs";
import {addPythonWorkerCells,pythonWorkerPositions} from "../../scripts/lib/candidate-python-worker-cells.mjs";

test("both ABI installations, author routes and independent relocated clients must match the original trial",()=>{
	const load=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
	const ledger=JSON.parse(load("ledger")),original=JSON.parse(load("python-workers")),map=new Map();
	assert.equal(addPythonWorkerCells(map,ledger,load),18);assert.deepEqual([...map.keys()],pythonWorkerPositions());
	for(const mutate of [
		r=>{delete r.evidence["311"];}
		, r=>{r.evidence["312"].passes.pop();}
		, r=>{r.evidence["311"].passes[1]=r.evidence["311"].passes[0];}
		, r=>{r.evidence["312"].independent.reviewed.relocated="0".repeat(64);}
		, r=>{r.evidence["311"].trial.releases.peer=r.evidence["311"].trial.releases.ordinary;}
		, r=>{r.evidence["311"].independent.ordinary.report.observed.boundaries=[];}
		, r=>{r.interpreters["312"].version=r.interpreters["311"].version;}
		, r=>{r.hosted.artifact++;}
	]){
		const r=structuredClone(original);mutate(r);const bytes=Buffer.from(canonicalJson(r));
		const l=structuredClone(ledger);l.pythonWorkers.receipt=sha256(bytes);const exact=new Map();
		assert.throws(()=>addPythonWorkerCells(exact,l,()=>bytes),{code: "ERR_ASSERTION"});assert.equal(exact.size,0);
	}
});

test("the worker preflight pins both actual callers, author routes and the builder",async()=>{
	const read=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
	const inputs=await pythonWorkerInputs(read);assert.equal(Object.keys(inputs).length,15);
	await assert.rejects(pythonWorkerInputs(p=>p.endsWith("/peers.py")?Buffer.from("another caller"):read(p)));
});
test("two builds on one ABI cannot fill in the second Python ABI",()=>{
	const groups=["CPython 311","CPython 312"],start="new build",finish="both: ";
	const lines=groups.flatMap(g=>["first","second"].flatMap(p=>[g+"/"+p+": "+start,g+"/"+p+" verified "+sha256(g)]));
	const ordered=[...lines,finish+sha256("all")],result=checkTrialBuildOrder(ordered,groups,start,finish);
	assert.deepEqual(result.series[groups[1]],[sha256(groups[1]),sha256(groups[1])]);
	assert.throws(()=>checkTrialBuildOrder(ordered.slice(2),groups,start,finish));
	assert.throws(()=>checkTrialBuildOrder([...lines.slice(4),...lines.slice(0,4),ordered.at(-1)],groups,start,finish));
	assert.throws(()=>checkTrialBuildOrder(ordered.map(s=>s.replace("CPython 312/second verified "+sha256(groups[1]),"CPython 312/second verified "+sha256(groups[0]))),groups,start,finish));
});
test("the Python worker gate remains closed without an archived run",()=>{
	const m=new Map(),keys=pythonWorkerPositions(),read=()=>Buffer.from("{}\n");
	assert.equal(addPythonWorkerCells(m,{candidate: corpusCandidate},read),0);
	assert.throws(()=>addPythonWorkerCells(m,{candidate: corpusCandidate,pythonWorkers: {receipt: sha256(read())}},read));
	assert.equal(m.size,0);assert.equal(new Set(keys).size,18);
	assert.ok(!keys.some(k=>k.endsWith("/field")||k.includes("/iterator/")||k.includes("/io/")));
});
const releases=Object.fromEntries(pythonWorkerRoutes.map((r,i)=>[r,{
	source: sha256(r)
	, receipt: sha256(r+"receipt")
	, wheel: {sha256: sha256(r+"wheel")}
	, broker: {sha256: sha256("runtime archive")}
	, runtime: "runtime"
	, runtimeVersion: "1+example"
	, tag: "cp311-cp311-linux_x86_64"
	, compiler: "lean"
	, binding: r==="peer"?"other":"primary"
	, publicIr: sha256("ir"+i)
	, sites: r==="peer"?null:expectedPythonWorkerSites()
	, manifest: sha256("manifest"+r)
}]));
test("both original worker and independent peer applications must run against both exact wheels",()=>{
	const pass="ok 1 - Python workers carry captured nominal objects but cannot dispatch Python members";
	const peer="independent package identity, separate binding generations, shared retirement and zero live leases passed";
	const owner="owner thread, nominal identity, scoped shutdown, callbacks, cursor and typed errors passed";
	const lines=["TAP version 13",pass,...["ordinary","reviewed"].flatMap(r=>[owner,peer].map(s=>"# "+r+" "+releases[r].wheel.sha256+" Python worker: "+s))];
	const tap=[...lines,"# Ordinary and reviewed Python nominal workers: "+releases.reviewed.publicIr,"1..1","# tests 1","# pass 1","# fail 0","# cancelled 0","# skipped 0","# todo 0","# duration_ms 123"].join("\n");
	pythonWorkerTap(tap,releases);
	for(const bad of [tap.replace(peer,""),tap.replace(releases.ordinary.wheel.sha256,releases.reviewed.wheel.sha256),tap.replace("TAP version 13",""),tap.replace("# skipped 0","# skipped 1"),tap.replace(pass,"not "+pass)])assert.throws(()=>pythonWorkerTap(bad,releases));
});
test("wheel agreement is per ABI and the digest must describe the installed consumer's actual output",()=>{
	const clients={};
	for(const route of ["ordinary","reviewed"])
	{
		const report={python: [3,11,18],observed: pythonWorkerBehavior,installed: pythonWorkerInstalled(releases,route)},digest=sha256(canonicalizeJsonValue(report)+"\n");
		clients[route]={report,cold: digest,relocated: digest};
	}
	const t={releases,clients};checkPythonWorkerTrials("311",[t,structuredClone(t)]);
	assert.throws(()=>checkPythonWorkerTrials("312",[t,t]));assert.throws(()=>checkPythonWorkerTrials("311",[t]));
	const altered=structuredClone(t);altered.releases.ordinary.broker.sha256=sha256("another runtime");
	assert.throws(()=>checkPythonWorkerTrials("311",[altered,altered]));assert.throws(()=>checkPythonWorkerTrials("311",[t,altered]));
	const spoof=structuredClone(t);spoof.clients.ordinary.cold=spoof.clients.ordinary.relocated=sha256("unexecuted");
	assert.throws(()=>checkPythonWorkerTrials("311",[spoof,spoof]));
	const field=structuredClone(t);
	for(const r of ["ordinary","reviewed"])field.releases[r].sites.slots[0]="record-with-box";
	assert.throws(()=>checkPythonWorkerTrials("311",[field,field]));
});

/** @file Refuse wrong interpreter floors, partial wheel trials, missing callers and different runtime dependencies. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {pythonWorkerInputs,pythonWorkerRoutes} from "../../scripts/lib/candidate-python-worker-packages.mjs";
import {pythonWorkerBehavior} from "../../scripts/lib/candidate-python-worker-client.mjs";
import {checkPythonWorkerTrials,pythonWorkerInstalled,pythonWorkerTap} from "../../scripts/lib/candidate-python-worker-trials.mjs";

test("the worker preflight pins both actual callers, author routes and the builder",async()=>{
	const read=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
	const inputs=await pythonWorkerInputs(read);assert.equal(Object.keys(inputs).length,15);
	await assert.rejects(pythonWorkerInputs(p=>p.endsWith("/peers.py")?Buffer.from("another caller"):read(p)));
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
	, sites: r==="peer"?null:{slots: 4}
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
});

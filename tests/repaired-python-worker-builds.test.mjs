/** @file An earlier successful Python install cannot cover a reused author root or a sibling's archive. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkPythonWorkerBuilds} from "../scripts/lib/repaired-python-worker-builds.mjs";
import {repairedPythonWorkerSpec} from "../scripts/lib/repaired-python-worker-origin.mjs";
import {repairedPythonWorkerPositions} from "../scripts/lib/repaired-python-worker-installs.mjs";
import {checkNamedPythonWorkers} from "../scripts/lib/candidate-python-worker-client.mjs";
test("Python workers require fresh paired CLI builds on both CPython ABIs for every primary and peer package",async()=>{
	const bytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/python-workers.json",import.meta.url));
	assert.equal(sha256(bytes),"f7aab1f68fc2865f370898d1c74e064b036226a09c0f8538227069b73714e9f2");
	const old=JSON.parse(bytes).evidence,calls=["311","312"].flatMap(floor=>["first","second"].map(pass=>{
		const {releases}=old[floor].trial,builds=["ordinary","reviewed","peer"].map(route=>{
			const p=releases[route];return {
				route
				, tree: p.source
				, binding: p.binding
				, runtime: p.runtime
				, receipt: p.receipt
				, packs: {component: p.wheel.sha256,runtime: p.broker.sha256}
				, cache: {policy: "off",directory: null}
				, targets: ["pypi"]
				, author: sha256(floor+pass+(route==="peer"?"peer":"author"))
				, output: sha256(floor+pass+route+"-release")};
		});
		return {floor,pass,builds,releases};
	}));
	checkPythonWorkerBuilds(calls);
	for(const edit of [
		c=>{c.pop();},c=>{c[1].builds[0].output=c[0].builds[0].output;}
		, c=>{c[2].builds[0].author=c[0].builds[0].author;}
		, c=>{c[0].builds[2].cache.policy="use";}
		, c=>{c[0].builds[1].packs.component=c[0].builds[0].packs.component;}
		, c=>{c[1].builds[0].packs.runtime=c[1].builds[0].packs.component;}
		, c=>{c[2].builds=c[0].builds;}
	]){const value=structuredClone(calls);edit(value);assert.throws(()=>checkPythonWorkerBuilds(value));}
});
test("out-of-order build captures and historical Python evidence cannot qualify a repaired wheel",async()=>{
	const spec=repairedPythonWorkerSpec,events=[];
	for(const floor of ["311","312"])for(const pass of ["first","second"])events.push("CPython "+floor+"/"+pass+": "+spec.start,"Worker CLI builds "+floor+" "+pass+" "+sha256(floor+pass),"CPython "+floor+"/"+pass+" verified "+sha256(floor));
	events.push(spec.finish+sha256("comparison"));const order=spec.checkOrder(events);
	assert.equal(order.captures["312"].second,sha256("312second"));
	const misplaced=[...events];[misplaced[1],misplaced[4]]=[misplaced[4],misplaced[1]];assert.throws(()=>spec.checkOrder(misplaced));
	assert.throws(()=>spec.checkOrder(events.filter(e=>!e.startsWith("Worker CLI builds 311 first"))));
	const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/python-workers.json",import.meta.url)));
	await assert.rejects(repairedPythonWorkerPositions(old));
});
test("real offline Python installer controls include both applications before and after relocation, never release credit",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/python-worker-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"164ddeca05453a55647257eac72520cc49f4b99615f705dfc0e44102b5d48424");
	const r=JSON.parse(raw),old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/python-workers.json",import.meta.url)));
	assert.deepEqual([r.hosted,r.log,r.comparison,r.client,r.inputs],[old.hosted,old.log,old.comparison,old.client,old.inputs]);
	for(const floor of ["311","312"])for(const route of ["ordinary","reviewed"])
	{
		const probe=r.evidence[floor].independent[route];assert.deepEqual(probe.report.observed,old.evidence[floor].trial.clients[route].report.observed);
		checkNamedPythonWorkers(probe.applications);const stale=structuredClone(probe.applications);delete stale["peers.py"].relocated;assert.throws(()=>checkNamedPythonWorkers(stale));
	}
	await assert.rejects(repairedPythonWorkerPositions(r));
});
test("18 repaired Python cases require both ABIs, two releases, peer and reinstalled callers",async()=>{
	const r=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/python-workers.json",import.meta.url)));
	const ids=await repairedPythonWorkerPositions(r);assert.deepEqual([ids.length,new Set(ids).size],[18,18]);
	for(const mutate of [
		v=>{v.hosted.artifact++;},v=>{v.evidence["312"]=v.evidence["311"];}
		, v=>{delete v.evidence["311"].independent.reviewed.applications["peers.py"].relocated;}
		, v=>{delete v.evidence["312"].trial.releases.peer;}
		, v=>{v.captures[0].builds[1].packs.component=v.captures[0].builds[2].packs.component;}
		, v=>{v.evidence["312"].independent.reviewed.report.python=[3,11,16];}]){const copy=structuredClone(r);mutate(copy);await assert.rejects(repairedPythonWorkerPositions(copy));}
});

/** @file Require eight actual captured Python builds and every exact installed execution before repaired acceptance. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {pythonRackAbis,pythonRackRoutes} from "./python-rack-original.mjs";
import {checkPythonRackControl,checkPythonRackOpened,checkPythonRackSources,pythonRackScope} from "./python-rack-control.mjs";
import {checkPythonRackCapture,checkPythonRackRefusal} from "./repaired-python-rack.mjs";
import {pythonRackGroups,repairedPythonRackProducer as p} from "./repaired-python-rack-origin.mjs";
import {checkStockPythonRack} from "./stock-python-rack.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
/**
 * This validates complete evidence; ledger admission separately pins the completed raw receipt and hosted provenance.
 *
 * @param control - Independently checked historical stock acceptance.
 * @param r - Actual repaired compiler, archive and installed acceptance.
 * @param expected - Separately authenticated producer provenance, never taken from this receipt.
 */
export function checkPythonRackRepair(control,r,expected)
{
	checkPythonRackControl(control);keys(expected,["kind","hosted","log","comparison","uploads"]);assert.deepEqual([expected.kind,expected.hosted],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1}]);for(const h of [expected.log,expected.comparison])assert.match(h,/^[a-f0-9]{64}$/u);keys(expected.uploads,pythonRackGroups);assert.equal(new Set(Object.values(expected.uploads).map(a=>a.id)).size,4);for(const a of Object.values(expected.uploads))
	{keys(a,["id","bytes","digest"]);assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonRackScope,product,p.verifier]);assert.deepEqual(r.provenance,expected);checkPythonRackSources(r.sources,true);keys(r.records,pythonRackRoutes);const roots=new Set(),groups={},tools={};
	for(const route of pythonRackRoutes)
	{
		const row=r.records[route];keys(row,["abis","stock"]);keys(row.abis,pythonRackAbis);const opened={};for(const abi of pythonRackAbis)
		{
			const v=row.abis[abi];keys(v,["group","trials","data","opened"]);assert.equal(v.trials.length,2);assert.deepEqual(v.trials.map(t=>[t.capture.abi,t.capture.route,t.capture.pass]),["first","second"].map(pass=>[abi,route,pass]));assert.deepEqual(v.data,v.trials[0].data);assert.deepEqual(v.trials[0].data,v.trials[1].data);for(const t of v.trials)
			{keys(t,["capture","data"]);checkPythonRackCapture(t.capture,t.data,roots);if(tools[abi])assert.deepEqual(t.capture.python,tools[abi]);else tools[abi]=t.capture.python;}
			if(route==="reviewed")
			{checkPythonRackRefusal(v.group.refusal,roots);assert.deepEqual(v.group.refusal.python,tools[abi]);}assert.deepEqual(v.group,{product,verifier: p.verifier,abi,route,sources: r.sources,refusal: route==="ordinary"?null:v.group.refusal,trials: v.trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data),opened: hash(v.opened)}))});groups[abi+"-"+route]=hash(v.group);checkPythonRackOpened(v,abi,route,true);assert.deepEqual(v.opened,control.records[route].abis[abi].opened);opened[abi]=v.opened;
		}
		checkStockPythonRack(row.stock,opened,r.sources,route);assert.deepEqual(row.stock,control.records[route].stock);
	}
	assert.notEqual(tools["311"].command,tools["312"].command);assert.notEqual(tools["311"].sha256,tools["312"].sha256);assert.equal(roots.size,20);assert.equal(hash(groups),expected.comparison);return r;
}

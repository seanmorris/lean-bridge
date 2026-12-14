/** @file Require eight actual captured Python builds and every exact installed execution before repaired acceptance. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {pythonCountingAbis,pythonCountingRoutes} from "./python-counting-original.mjs";
import {checkPythonCountingControl,checkPythonCountingOpened,checkPythonCountingSources,pythonCountingScope} from "./python-counting-control.mjs";
import {checkPythonCountingCapture} from "./repaired-python-counting.mjs";
import {pythonCountingGroups,repairedPythonCountingProducer as p} from "./repaired-python-counting-origin.mjs";
import {checkStockPythonCounting} from "./stock-python-counting.mjs";
import {checkCountingProtocolObservation} from "./python-counting-protocols.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
/**
 * This validates complete evidence; ledger admission separately pins the completed raw receipt and hosted provenance.
 *
 * @param control - Independently checked historical stock acceptance.
 * @param r - Actual repaired compiler, archive and installed acceptance.
 * @param expected - Separately authenticated producer provenance, never taken from this receipt.
 */
export function checkPythonCountingRepair(control,r,expected)
{
	checkPythonCountingControl(control);keys(expected,["kind","hosted","log","comparison","uploads"]);assert.deepEqual([expected.kind,expected.hosted],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1}]);for(const h of [expected.log,expected.comparison])assert.match(h,/^[a-f0-9]{64}$/u);keys(expected.uploads,pythonCountingGroups);assert.equal(new Set(Object.values(expected.uploads).map(a=>a.id)).size,4);for(const a of Object.values(expected.uploads))
	{keys(a,["id","bytes","digest"]);assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonCountingScope,product,p.verifier]);assert.deepEqual(r.provenance,expected);checkPythonCountingSources(r.sources);keys(r.records,pythonCountingRoutes);const roots=new Set(),groups={},tools={};
	for(const route of pythonCountingRoutes)
	{
		const row=r.records[route];keys(row,["abis","stock"]);keys(row.abis,pythonCountingAbis);const opened={};for(const abi of pythonCountingAbis)
		{
			const v=row.abis[abi];keys(v,["group","trials","data","opened"]);assert.equal(v.trials.length,2);assert.deepEqual(v.trials.map(t=>[t.capture.abi,t.capture.route,t.capture.pass]),["first","second"].map(pass=>[abi,route,pass]));assert.deepEqual(v.data,v.trials[0].data);assert.deepEqual(v.trials[0].data,v.trials[1].data);for(const t of v.trials)
			{keys(t,["capture","data"]);checkPythonCountingCapture(t.capture,t.data,roots);if(tools[abi])assert.deepEqual(t.capture.python,tools[abi]);else tools[abi]=t.capture.python;}
			assert.deepEqual(v.group,{product,verifier: p.verifier,abi,route,sources: r.sources,protocols: route==="ordinary"?null:checkCountingProtocolObservation(v.group.protocols,v.data.elaboration,v.data.ir),trials: v.trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data),opened: hash(v.opened)}))});groups[abi+"-"+route]=hash(v.group);checkPythonCountingOpened(v,abi,route,true);assert.deepEqual(v.opened,control.records[route].abis[abi].opened);opened[abi]=v.opened;
		}
		checkStockPythonCounting(row.stock,opened,r.sources,route);assert.deepEqual(row.stock,control.records[route].stock);
	}
	assert.notEqual(tools["311"].command,tools["312"].command);assert.notEqual(tools["311"].sha256,tools["312"].sha256);assert.equal(roots.size,16);assert.equal(hash(groups),expected.comparison);return r;
}

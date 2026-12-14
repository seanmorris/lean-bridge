/** @file Admit only the four actual original cold captures and complete independent nominal installed observations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {pythonNominalRoutes} from "./python-nominal-original.mjs";
import {pythonNominalPins,pythonNominalReviewHash} from "./python-nominal-contract.mjs";
import {pythonNominalSourceTree} from "./repaired-python-nominal.mjs";
import {checkPythonNominalControl,pythonNominalScope} from "./python-nominal-control.mjs";
import {checkStockPythonNominal,pythonNominalCallers} from "./stock-python-nominal.mjs";
import {repairedPythonNominalProducer as p} from "./repaired-python-nominal-origin.mjs";
export const pythonNominalBuildData={ordinary: {data: "9f5ea887d7638b1027236d0cd6678ca61301c8be8b77d7e1665136750dbe12a1",manifest: "d56caec15585be00368ec0d9cb1b6605d59384fb19211e83e531bc0cf12a9165"},reviewed: {data: "a760c92ec15bb09ac2d97ea87b0d2b58789483346ba5b54fbffc699a7ecf11d9",manifest: "caa11c80ea8e5f56a797f3964ffd1d0dea76e3e997eb4dd3c3b5f65f363e9d6b"}};
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
/**
 * Compact records keep complete model/manifest hashes, all actual invocation fields and complete archive/installed inventories.
 * Collectors must reopen the full models and all archives before emitting them; original runner comparison hashes bind those reads.
 *
 * @param control - Independently executed original stock control.
 * @param r - Actual repaired compiler and installed acceptance.
 * @param expected - Separately authenticated original hosted authority.
 */
export function checkPythonNominalRepair(control,r,expected)
{
	checkPythonNominalControl(control);keys(expected,["kind","hosted","log","comparison","uploads"]);assert.deepEqual([expected.kind,expected.hosted],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1}]);keys(expected.uploads,pythonNominalRoutes);for(const h of [expected.log,expected.comparison])assert.match(h,/^[a-f0-9]{64}$/u);assert.notEqual(expected.uploads.ordinary.id,expected.uploads.reviewed.id);for(const a of Object.values(expected.uploads))
	{keys(a,["id","bytes","digest"]);assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonNominalScope,product,p.verifier]);assert.deepEqual(r.provenance,expected);assert.deepEqual(r.sources,{product,tree: pythonNominalSourceTree,review: pythonNominalReviewHash,caller: pythonNominalCallers.consumer});keys(r.records,pythonNominalRoutes);const roots=new Set(),groups={};for(const route of pythonNominalRoutes)
	{
		const row=r.records[route],pin=pythonNominalPins[route],captured=pythonNominalBuildData[route];keys(row,["group","captures","data","opened","stock"]);assert.equal(row.data,captured.data);assert.equal(row.captures.length,2);for(const [i,c] of row.captures.entries())
		{
			assert.deepEqual(c,{product,route,pass: ["first","second"][i],author: c.author,output: c.output,targets: ["pypi"],cache: {policy: "off",directory: null},lakeMode: "original-lock-absent",tree: pin.tree,config: pin.config,review: route==="reviewed"?pythonNominalReviewHash:null,model: pin.model,component: pin.component,manifest: captured.manifest,receipt: pin.receipt,archive: pin.archive});for(const root of [c.author,c.output])
			{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused full nominal compiler root");roots.add(root);}
		}assert.deepEqual(row.group,{product,verifier: p.verifier,route,sources: r.sources,trials: row.captures.map(c=>({capture: hash(c),semantic: row.data,opened: hash(row.opened)}))});groups[route]=hash(row.group);assert.deepEqual(row.opened,control.records[route].opened);checkStockPythonNominal(row.stock,row.opened,route);assert.deepEqual(row.stock,control.records[route].stock);
	}assert.equal(roots.size,8);assert.equal(hash(groups),expected.comparison);return r;
}

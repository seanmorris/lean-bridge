/** @file Strict original Python Journal controls join both independently authenticated ABI lanes, never repaired credit. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {nativeIoOrigin} from "./candidate-native-io-origin.mjs";
import {pythonJournalAbis,pythonJournalOriginal,pythonJournalOriginalHashes,pythonJournalRoutes} from "./python-journal-original.mjs";
import {pythonJournalAuthorPins as pins} from "./repaired-python-journal.mjs";
import {checkStockPythonJournal} from "./stock-python-journal.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const pythonJournalScope="independent-installed-python-direct-io";
export const pythonJournalOpenedPins={"311": {ordinary: "5e13b837b3f59342da9f17595cd96360718cb92a802eb39d012da055e4592392",reviewed: "a3ccd3298e13b405a4d2ecbfd72ad344dbf86f398193e02f3f02a0546b56b6c0"},"312": {ordinary: "c0aa8598703ff46365c99db70b1ef6b98f62b445cb49c5104dd7d3d8e849e254",reviewed: "4b2fdc69c701c6558b65e68464ebca99a1f8f504481a7e6526519bbec6d40fc5"}};
/**
 * Pin unchanged author/caller bytes and the independent boundary and mapped-library observer.
 *
 * @param sources - Actual immutable compiler and verifier input hashes.
 * @param repaired - Whether the inspected unrelated helper repair is present.
 */
export function checkPythonJournalSources(sources,repaired)
{
	const {["verifier:boundary.py"]: boundary,["verifier:observe.py"]: observe,...base}=sources;assert.equal(boundary,"1c6d8f8a23bb960892ea2c1c5506d820a6b6014d7b5adcd9963af1eeb0e2a3d7");assert.equal(observe,"f65c05842d18aefe31599deca9690b05a8a5faf228a2b8f15ef623025812a82f");assert.equal(hash(base),repaired?pins.sources:pins.controlSources);
}
/**
 * Bind complete archive inventories and actual compiler files to Python's own original acceptance.
 *
 * @param row - Independently reopened ABI-specific handoff.
 * @param abi - Required interpreter ABI.
 * @param route - Original ordinary or independently reviewed selection.
 * @param repaired - Whether actual compiler manifests are also retained.
 */
export function checkPythonJournalOpened(row,abi,route,repaired=false)
{
	const {data: d,opened}=row,old=pythonJournalOriginal(abi),r=old.routes.find(r=>r.route===route);keys(d,["configuration","configurationSource","receipt","ir","elaboration",...repaired?["manifest"]:[]]);keys(opened,["facts","files"]);assert.deepEqual([hash(d.configuration),d.configurationSource,hash(d.receipt),hash(d.ir),hash(d.elaboration),hash(opened)],[pins.config,pins.configurationSource,r.receipt,pins.review,pins[route].elaboration,pythonJournalOpenedPins[abi][route]]);assert.deepEqual(d.receipt.packages.flatMap(p=>p.artifacts),r.artifacts);assert.deepEqual([opened.facts.fact.receipt,opened.facts.fact.tree,opened.facts.fact.review,opened.facts.fact.elaboration],[r.receipt,r.sourceTree,pins.review,pins[route].elaboration]);
}
/**
 * Require both successful original ABI lanes and every source-free original and boundary execution.
 *
 * @param r - Complete canonical historical stock acceptance.
 */
export function checkPythonJournalControl(r)
{
	keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonJournalScope,corpusCandidate,nativeIoOrigin.verifier]);checkPythonJournalSources(r.sources,false);keys(r.records,pythonJournalRoutes);const origins={};for(const abi of pythonJournalAbis)
	{const old=pythonJournalOriginal(abi);origins[abi]={acceptance: pythonJournalOriginalHashes[abi],hosted: old.hosted,log: old.log,verifier: nativeIoOrigin.verifier,comparison: old.comparison};}assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",origins});
	for(const route of pythonJournalRoutes)
	{
		const row=r.records[route];keys(row,["abis","stock"]);keys(row.abis,pythonJournalAbis);for(const abi of pythonJournalAbis)
		{const v=row.abis[abi];keys(v,["original","data","opened"]);assert.deepEqual(v.original,pythonJournalOriginal(abi).routes.find(r=>r.route===route));checkPythonJournalOpened(v,abi,route);}checkStockPythonJournal(row.stock,Object.fromEntries(pythonJournalAbis.map(abi=>[abi,row.abis[abi].opened])),r.sources,route);
	}return r;
}

/** @file Bind complete Python Rack field controls to their own original imports, independent reviewed API and both stock ABIs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {pythonRackAbis,pythonRackOriginal,pythonRackOriginalHash,pythonRackRoutes} from "./python-rack-original.mjs";
import {pythonRackPins} from "./repaired-python-rack.mjs";
import {checkStockPythonRack} from "./stock-python-rack.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const pythonRackScope="independent-installed-python-host-object-fields";
export const pythonRackOpenedPins={"311": {ordinary: "4842e28e7f8c0370e8ea17a48dddf4b91c83ee2a72ec10cc5923e480651db12a",reviewed: "5d08aec846d5488209e0074da296a9d98bdf590c925f750e862056f9ed2eb7c5"},"312": {ordinary: "01286b85b9772e21672e716dd1c77d59ab0a13a8fa9cfa60a87f711b5254eb78",reviewed: "7f662fbb14e77312600a7edc262f698f49bdbf4129c080eadd0d674f7a1b5bb3"}};
/**
 * Pin immutable original compiler/caller bytes and the separately authored field/lifetime observations.
 *
 * @param sources - Actual immutable producer and verifier input hashes.
 * @param repaired - Whether the inspected shared C/C++ helper repair is present.
 */
export function checkPythonRackSources(sources,repaired=false)
{
	const {["verifier:boundary.py"]: boundary,["verifier:observe.py"]: observe,...base}=sources;assert.equal(boundary,"91e7b53a1bc9a9c27eb0124cd26ce2722afa7c6575e7dd5a179812c336e2d988");assert.equal(observe,"cede6cb4a393b68c4e42c627ef11e643392430c90ef1b6568c15b73caaf1c4cd");assert.equal(hash(base),repaired?pythonRackPins.sources:pythonRackPins.controlSources);
}
/**
 * Bind every source-derived public adapter and archive member to the independently authenticated original author/ABI handoff.
 *
 * @param row - Actual source/import configuration and complete reopened wheel inventories.
 * @param abi - Required CPython ABI.
 * @param route - Original ordinary or independently reviewed author.
 * @param repaired - Whether actual native compiler manifests are retained too.
 */
export function checkPythonRackOpened(row,abi,route,repaired=false)
{
	const {data: d,opened}=row,original=pythonRackOriginal().floors[abi].facts[route],pin=pythonRackPins[route];keys(d,["configuration","imports","importsSource","receipt","ir","elaboration",...repaired?["manifest"]:[]]);keys(opened,["facts","files"]);assert.deepEqual([hash(d.configuration),hash(d.imports),d.importsSource,hash(d.receipt),hash(d.ir),hash(d.elaboration),hash(opened)],[pin.config,pythonRackPins.imports,pythonRackPins.importsSource,original.receipt,pin.ir,pin.elaboration,pythonRackOpenedPins[abi][route]]);assert.deepEqual(opened.facts.fact,original);assert.equal(d.receipt.source.treeSha256,pin.tree);assert.equal(d.elaboration.hostImportsSourceSha256,d.importsSource);
}
/**
 * Require original job provenance and both ABI floors, public field identity, lifetime and relocation observations.
 *
 * @param r - Complete canonical original stock acceptance.
 */
export function checkPythonRackControl(r)
{
	const old=pythonRackOriginal();keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonRackScope,corpusCandidate,old.verifier]);checkPythonRackSources(r.sources);assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: pythonRackOriginalHash,hosted: old.hosted,log: old.log,comparison: old.comparison});keys(r.records,pythonRackRoutes);
	for(const route of pythonRackRoutes)
	{
		const row=r.records[route];keys(row,["abis","stock"]);keys(row.abis,pythonRackAbis);for(const abi of pythonRackAbis)
		{const v=row.abis[abi];keys(v,["original","data","opened"]);assert.deepEqual(v.original,old.floors[abi].facts[route]);checkPythonRackOpened(v,abi,route);}checkStockPythonRack(row.stock,Object.fromEntries(pythonRackAbis.map(abi=>[abi,row.abis[abi].opened])),r.sources,route);
	}return r;
}

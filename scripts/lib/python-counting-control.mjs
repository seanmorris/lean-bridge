/** @file Require Counting's own authenticated two-ABI controls, full wheel inventories and all stock cursor observations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {pythonCountingAbis,pythonCountingOriginal,pythonCountingOriginalHash,pythonCountingRoutes} from "./python-counting-original.mjs";
import {pythonCountingPins} from "./repaired-python-counting.mjs";
import {checkStockPythonCounting} from "./stock-python-counting.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const pythonCountingScope="independent-installed-python-immediate-iterators";
export const pythonCountingOpenedPins={"311": {ordinary: "bf44e07e95f705e23fbfeeb482ec26142b441cb14c47c024c4d8824db559db4f",reviewed: "5167438456aacab39609eb10adcf0ead95fe812c0d490641bd724a516c96b346"},"312": {ordinary: "5cd144594eaff82c7a928c76debca280c096c8e3300f912c0dea50bcadff0069",reviewed: "2eb20e991b5dc080f0ef129e04b5e2688e2e41d7b36ec5baa722d7e91d3b04f1"}};
/**
 * Keep the original compiled fixture, adapters and both original callers separate from independent verifier probes.
 *
 * @param sources - Actual immutable product and verifier input hashes.
 */
export function checkPythonCountingSources(sources)
{
	const {["verifier:boundary.py"]: boundary,["verifier:observe.py"]: observe,...base}=sources;assert.equal(boundary,"be3c18d82b94952d819bad7f3a90029bd9f5840e54026b797b2992b67122fb14");assert.equal(observe,"193d4d57007290ac55879b2bb4323ce52ffcf95f1b64817e63641add01929e23");assert.equal(hash(base),pythonCountingPins.sources);
}
/**
 * Join the complete source-derived public facade and every wheel member to Python's own independently authenticated originals.
 *
 * @param row - Complete compiler files and independently reopened archive contents.
 * @param abi - Required CPython ABI.
 * @param route - Ordinary or independently reviewed author.
 * @param repaired - Whether the actual native compiler manifest is retained too.
 */
export function checkPythonCountingOpened(row,abi,route,repaired=false)
{
	const {data: d,opened}=row,original=pythonCountingOriginal().floors[abi].facts[route],pin=pythonCountingPins[route];keys(d,["configuration","receipt","ir","elaboration",...repaired?["manifest"]:[]]);keys(opened,["facts","files"]);assert.deepEqual([hash(d.configuration),hash(d.receipt),hash(d.ir),hash(d.elaboration),hash(opened)],[pin.config,original.receipt,pythonCountingPins.review,pin.elaboration,pythonCountingOpenedPins[abi][route]]);assert.deepEqual(opened.facts.fact,original);assert.equal(d.receipt.source.treeSha256,pin.tree);
}
/**
 * Both ABI floors, original job provenance and every original/boundary/relocated execution are mandatory.
 *
 * @param r - Complete canonical historical stock acceptance.
 */
export function checkPythonCountingControl(r)
{
	const old=pythonCountingOriginal();keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,pythonCountingScope,corpusCandidate,old.verifier]);checkPythonCountingSources(r.sources);assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: pythonCountingOriginalHash,hosted: old.hosted,log: old.log,comparison: old.comparison});keys(r.records,pythonCountingRoutes);
	for(const route of pythonCountingRoutes)
	{
		const row=r.records[route];keys(row,["abis","stock"]);keys(row.abis,pythonCountingAbis);for(const abi of pythonCountingAbis)
		{const v=row.abis[abi];keys(v,["original","data","opened"]);assert.deepEqual(v.original,old.floors[abi].facts[route]);checkPythonCountingOpened(v,abi,route);}checkStockPythonCounting(row.stock,Object.fromEntries(pythonCountingAbis.map(abi=>[abi,row.abis[abi].opened])),r.sources,route);
	}return r;
}

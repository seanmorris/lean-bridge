/** @file Collect authenticated original Rack wheels and actual source-free pip executions on both ABIs. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {pythonRackAbis,pythonRackOriginal,pythonRackOriginalHash,pythonRackRoutes} from "./lib/python-rack-original.mjs";
import {repairedPythonRackInputs} from "./lib/repaired-python-rack.mjs";
import {openStockPythonRack} from "./lib/stock-python-rack.mjs";
import {checkPythonRackControl,pythonRackScope} from "./lib/python-rack-control.mjs";
const [checkout,root,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const inputs=await repairedPythonRackInputs(await realpath(checkout),corpusCandidate),read=async p=>JSON.parse(await readFile(p)),origin=await read(join(root,"control/origin.json")),old=pythonRackOriginal();assert.deepEqual([origin.schemaVersion,origin.product,origin.verifier,origin.acceptance],[1,corpusCandidate,old.verifier,pythonRackOriginalHash]);assert.deepEqual(origin.inputs,old.inputs);const records={};
for(const route of pythonRackRoutes)
{
	const abis={};for(const abi of pythonRackAbis)
	{const dir=join(root,"control",abi,route),data=await read(join(dir,"data.json")),opened=await openStockPythonRack(join(dir,"handoff"),data,abi,route);abis[abi]={original: old.floors[abi].facts[route],data,opened};}records[route]={abis,stock: await read(join(root,"stock-"+route+"-control.json"))};
}
const result={schemaVersion: 1,scope: pythonRackScope,product: corpusCandidate,verifier: old.verifier,sources: inputs.sources,provenance: {kind: "authenticated-historical-control",acceptance: pythonRackOriginalHash,hosted: origin.hosted,log: origin.log,comparison: origin.comparison},records};checkPythonRackControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified original stock Python Rack controls "+sha256(raw));

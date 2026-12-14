/** @file Collect authenticated original Counting wheels and actual source-free pip executions on both ABIs. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {pythonCountingAbis,pythonCountingOriginal,pythonCountingOriginalHash,pythonCountingRoutes} from "./lib/python-counting-original.mjs";
import {repairedPythonCountingInputs} from "./lib/repaired-python-counting.mjs";
import {openStockPythonCounting} from "./lib/stock-python-counting.mjs";
import {checkPythonCountingControl,pythonCountingScope} from "./lib/python-counting-control.mjs";
const [checkout,root,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const inputs=await repairedPythonCountingInputs(await realpath(checkout),corpusCandidate),read=async p=>JSON.parse(await readFile(p)),origin=await read(join(root,"control/origin.json")),old=pythonCountingOriginal();assert.deepEqual([origin.schemaVersion,origin.product,origin.verifier,origin.acceptance],[1,corpusCandidate,old.verifier,pythonCountingOriginalHash]);assert.deepEqual(origin.inputs,old.inputs);const records={};
for(const route of pythonCountingRoutes)
{
	const abis={};for(const abi of pythonCountingAbis)
	{const dir=join(root,"control",abi,route),data=await read(join(dir,"data.json")),opened=await openStockPythonCounting(join(dir,"handoff"),data,abi,route);abis[abi]={original: old.floors[abi].facts[route],data,opened};}records[route]={abis,stock: await read(join(root,"stock-"+route+"-control.json"))};
}
const result={schemaVersion: 1,scope: pythonCountingScope,product: corpusCandidate,verifier: old.verifier,sources: inputs.sources,provenance: {kind: "authenticated-historical-control",acceptance: pythonCountingOriginalHash,hosted: origin.hosted,log: origin.log,comparison: origin.comparison},records};checkPythonCountingControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified original stock Python Counting controls "+sha256(raw));

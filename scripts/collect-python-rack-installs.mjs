/** @file Join all eight authenticated compiler captures with independently executed pip consumers before writing acceptance. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonRackAbis,pythonRackRoutes} from "./lib/python-rack-original.mjs";
import {pythonRackScope} from "./lib/python-rack-control.mjs";
import {fetchRepairedPythonRackOrigin,pythonRackRepairedProvenance,repairedPythonRackProducer as p} from "./lib/repaired-python-rack-origin.mjs";
import {checkPythonRackRepair} from "./lib/python-rack-repair.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const read=async path=>{const raw=await readFile(path),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;},original=await readFile(new URL("../docs/evidence/package-repair-f3376a0/python-rack-control.json",import.meta.url));assert.equal(sha256(original),"082281df43e770ada4c88f7d1aef8100e85048a6fbf0845cff9f2b6ca9b9b1f9");const origin=await read(join(root,"repair/origin.json")),provenance=pythonRackRepairedProvenance(fetchRepairedPythonRackOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);const records={};
for(const route of pythonRackRoutes)
{
	const abis={};for(const abi of pythonRackAbis)abis[abi]=origin.records[abi+"-"+route];records[route]={abis,stock: await read(join(root,"stock-"+route+"-repair.json"))};
}
const result={schemaVersion: 1,scope: pythonRackScope,product,verifier: p.verifier,sources: origin.sources,provenance,records};checkPythonRackRepair(JSON.parse(original),result,provenance);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock repaired Python Rack signatures across both ABIs "+sha256(raw));

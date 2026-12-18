/** @file Join all eight authenticated compiler captures with independently executed pip consumers before writing acceptance. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonCountingAbis,pythonCountingRoutes} from "./lib/python-counting-original.mjs";
import {pythonCountingScope} from "./lib/python-counting-control.mjs";
import {fetchRepairedPythonCountingOrigin,pythonCountingRepairedProvenance,repairedPythonCountingProducer as p} from "./lib/repaired-python-counting-origin.mjs";
import {checkPythonCountingRepair} from "./lib/python-counting-repair.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const read=async path=>{const raw=await readFile(path),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;},original=await readFile(new URL("../docs/evidence/package-repair-f3376a0/python-counting-control.json",import.meta.url));assert.equal(sha256(original),"ee90d4b3610b30f63592498a74adea1ea7701255668bcc6c7428748dad91d76e");const origin=await read(join(root,"repair/origin.json")),provenance=pythonCountingRepairedProvenance(fetchRepairedPythonCountingOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);const records={};
for(const route of pythonCountingRoutes)
{
	const abis={};for(const abi of pythonCountingAbis)abis[abi]=origin.records[abi+"-"+route];records[route]={abis,stock: await read(join(root,"stock-"+route+"-repair.json"))};
}
const result={schemaVersion: 1,scope: pythonCountingScope,product,verifier: p.verifier,sources: origin.sources,provenance,records};checkPythonCountingRepair(JSON.parse(original),result,provenance);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock repaired Python Counting signatures across both ABIs "+sha256(raw));

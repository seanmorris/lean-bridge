/** @file Join all eight authenticated compiler captures with independently executed pip consumers before writing acceptance. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonJournalAbis,pythonJournalRoutes} from "./lib/python-journal-original.mjs";
import {pythonJournalScope} from "./lib/python-journal-control.mjs";
import {fetchRepairedPythonJournalOrigin,pythonJournalRepairedProvenance,repairedPythonJournalProducer as p} from "./lib/repaired-python-journal-origin.mjs";
import {checkPythonJournalRepair} from "./lib/python-journal-repair.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const read=async path=>{const raw=await readFile(path),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;},original=await readFile(new URL("../docs/evidence/package-repair-f3376a0/python-journal-control.json",import.meta.url));assert.equal(sha256(original),"04026e5c017009469b60f53be72ea248f94f01ede5e28934f1db0e579865e4a3");const origin=await read(join(root,"repair/origin.json")),provenance=pythonJournalRepairedProvenance(fetchRepairedPythonJournalOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);const records={};
for(const route of pythonJournalRoutes)
{
	const abis={};for(const abi of pythonJournalAbis)abis[abi]=origin.records[abi+"-"+route];records[route]={abis,stock: await read(join(root,"stock-"+route+"-repair.json"))};
}
const result={schemaVersion: 1,scope: pythonJournalScope,product,verifier: p.verifier,sources: origin.sources,provenance,records};checkPythonJournalRepair(JSON.parse(original),result,provenance);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock repaired Python Journal signatures across both ABIs "+sha256(raw));

/** @file Reopen full original/repaired models and exact wheels, reauthenticate hosted provenance, then collect real stock executions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {fetchPythonNominalOriginal,pythonNominalOriginalHash,pythonNominalRoutes} from "./lib/python-nominal-original.mjs";
import {pythonNominalReviewHash} from "./lib/python-nominal-contract.mjs";
import {fetchRepairedPythonNominalOrigin,pythonNominalRepairedProvenance,repairedPythonNominalProducer as p} from "./lib/repaired-python-nominal-origin.mjs";
import {checkPythonNominalCapture} from "./lib/repaired-python-nominal.mjs";
import {checkPythonNominalControl,pythonNominalScope} from "./lib/python-nominal-control.mjs";
import {checkPythonNominalRepair} from "./lib/python-nominal-repair.mjs";
import {openStockPythonNominal,pythonNominalCallers} from "./lib/stock-python-nominal.mjs";
const [mode,root,destination,...extra]=process.argv.slice(2);assert.ok(["--control","--repair"].includes(mode)&&destination&&!extra.length);const repaired=mode==="--repair",read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},hash=v=>sha256(canonicalJson(v)),records={},roots=new Set(),stage=join(root,repaired?"repair":"control"),origin=await read(join(stage,"origin.json"));let sources,provenance;
if(repaired)
{sources=origin.sources;provenance=pythonNominalRepairedProvenance(fetchRepairedPythonNominalOrigin());assert.deepEqual(origin.provenance,provenance);assert.deepEqual([origin.product,origin.verifier],[product,p.verifier]);}else
{const {old,log}=fetchPythonNominalOriginal();assert.deepEqual([origin.product,origin.acceptance,origin.hosted,origin.log],[corpusCandidate,pythonNominalOriginalHash,old.hosted,log]);sources={review: pythonNominalReviewHash,callers: pythonNominalCallers};provenance={kind: "authenticated-historical-control",acceptance: pythonNominalOriginalHash,hosted: old.hosted,log};}
for(const route of pythonNominalRoutes)
{
	const v=origin.records[route],folder=join(stage,route),data=await read(join(folder,"data.json"));assert.deepEqual(data,v.data);const opened=await openStockPythonNominal(join(folder,"handoff"),data,route),stock=await read(join(root,"stock-"+route+(repaired?"-repair":"-control")+".json"));if(repaired)
	{
		assert.deepEqual(opened,v.opened);assert.equal(v.trials.length,2);assert.deepEqual(v.trials.map(t=>[t.capture.route,t.capture.pass]),["first","second"].map(pass=>[route,pass]));for(const t of v.trials)
		{assert.deepEqual(t.data,data);checkPythonNominalCapture(t.capture,t.data,roots);}records[route]={group: v.group,captures: v.trials.map(t=>t.capture),data: hash(data),opened,stock};
	}else records[route]={original: v.original,data: hash(data),opened,stock};
}
const result={schemaVersion: 1,scope: pythonNominalScope,product: repaired?product:corpusCandidate,verifier: repaired?p.verifier:corpusCandidate,sources,provenance,records};if(repaired)
{assert.equal(roots.size,8);const control=await read(new URL("../docs/evidence/package-repair-f3376a0/python-nominal-control.json",import.meta.url));checkPythonNominalRepair(control,result,provenance);}else checkPythonNominalControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified full Python nominal "+(repaired?"repaired installed acceptance":"original stock controls")+" "+sha256(raw));

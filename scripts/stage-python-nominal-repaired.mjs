/** @file Reopen both authentic nominal releases, both actual cold captures per author, and retain the exact installed handoffs. */
import assert from "node:assert/strict";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonNominalRoutes} from "./lib/python-nominal-original.mjs";
import {repairedPythonNominalInputs,checkPythonNominalCapture} from "./lib/repaired-python-nominal.mjs";
import {fetchRepairedPythonNominalOrigin,pythonNominalRepairedProvenance,repairedPythonNominalProducer as p} from "./lib/repaired-python-nominal-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockPythonNominal} from "./lib/stock-python-nominal.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedPythonNominalInputs(cwd),out=resolve(destination),origin=fetchRepairedPythonNominalOrigin(),hash=v=>sha256(canonicalJson(v)),save=(f,v)=>writeFile(f,canonicalJson(v),{flag: "wx"}),roots=new Set(),records={};await mkdir(out);
for(const route of pythonNominalRoutes)
{
	records[route]=await withBoundedCandidateArchive(origin.uploads[route],null,128,async root=>{
		await assertTrialNames(root,["first","second","group.json","handoff"]);const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);const trials=[];for(const pass of ["first","second"])
		{
			const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json"]);const capture=await read(join(dir,"capture.json")),data=await read(join(dir,"data.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);assert.deepEqual(data.receipt,receipt);checkPythonNominalCapture(capture,data,roots);trials.push({capture,data});
		}assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockPythonNominal(handoff,data,route),group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: p.verifier,route,sources: inputs.sources,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data),opened: hash(opened)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);const folder=join(out,route),retained=join(folder,"handoff");await mkdir(join(retained,"archives"),{recursive: true});for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))])await copyFile(join(handoff,name),join(retained,name));await save(join(folder,"data.json"),data);return {group,trials,data,opened};
	});console.log("Authenticated repaired Python nominal "+route+" "+hash(records[route]));
}
assert.equal(roots.size,8);assert.equal(hash(Object.fromEntries(Object.entries(records).map(([r,v])=>[r,hash(v.group)]))),origin.comparison);const caller=await readFile(join(cwd,"tests/fixtures/nominal-primitive-subtype-consumers/python.py"));assert.equal(sha256(caller),inputs.sources.caller);await writeFile(join(out,"consumer.py"),caller,{flag: "wx"});const result={schemaVersion: 1,product,verifier: p.verifier,sources: inputs.sources,provenance: pythonNominalRepairedProvenance(origin),records};await save(join(out,"origin.json"),result);console.log("Authenticated four real full Python nominal cold compiler builds "+hash(result));

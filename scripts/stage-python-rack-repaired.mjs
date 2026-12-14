/** @file Authenticate all eight repaired Python builds, then retain one deduplicated, exact two-ABI wheel feed per author. */
import assert from "node:assert/strict";
import {copyFile,link,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonRackAbis,pythonRackRoutes} from "./lib/python-rack-original.mjs";
import {checkPythonRackCapture,checkPythonRackRefusal,repairedPythonRackInputs} from "./lib/repaired-python-rack.mjs";
import {fetchRepairedPythonRackOrigin,repairedPythonRackProducer as p} from "./lib/repaired-python-rack-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockPythonRack} from "./lib/stock-python-rack.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedPythonRackInputs(cwd),out=resolve(destination),origin=fetchRepairedPythonRackOrigin(),hash=v=>sha256(canonicalJson(v)),save=(f,v)=>writeFile(f,canonicalJson(v),{flag: "wx"}),roots=new Set(),pool=new Set(),records={},uploads=Object.fromEntries(Object.entries(origin.uploads).map(([g,a])=>[g,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]));await mkdir(out);await mkdir(join(out,"pool"));
for(const abi of pythonRackAbis)
{
	await mkdir(join(out,abi));for(const route of pythonRackRoutes)
	{
		const key=abi+"-"+route;records[key]=await withBoundedCandidateArchive(origin.uploads[key],null,128,async root=>{
			await assertTrialNames(root,["first","second","group.json","handoff"]);const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);const trials=[];
			for(const pass of ["first","second"])
			{
				const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json"));assert.deepEqual([capture.abi,capture.route,capture.pass],[abi,route,pass]);assert.deepEqual(data.receipt,receipt);checkPythonRackCapture(capture,data,roots);trials.push({capture,data});
			}
			assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockPythonRack(handoff,data,abi,route),group=await read(join(root,"group.json"));if(route==="reviewed")
			{checkPythonRackRefusal(group.refusal,roots);assert.deepEqual(group.refusal.python,trials[0].capture.python);}assert.deepEqual(group,{product,verifier: p.verifier,abi,route,sources: inputs.sources,refusal: route==="ordinary"?null:group.refusal,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data),opened: hash(opened)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[key]);const folder=join(out,abi,route),retained=join(folder,"handoff");await mkdir(join(retained,"archives"),{recursive: true});for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json"])await copyFile(join(handoff,name),join(retained,name));
			for(const pkg of receipt.packages)for(const a of pkg.artifacts)
			{const file=join(out,"pool",a.sha256+".whl");if(!pool.has(a.sha256))
				{await link(join(handoff,a.path),file);pool.add(a.sha256);}assert.equal(sha256(await readFile(file)),a.sha256);await link(file,join(retained,a.path));}await save(join(folder,"data.json"),data);return {group,trials,data,opened};
		});console.log("Authenticated repaired Python Rack "+key+" "+hash(records[key]));
	}
}
assert.equal(roots.size,20);assert.equal(pool.size,5);assert.equal(hash(Object.fromEntries(Object.entries(records).map(([g,r])=>[g,hash(r.group)]))),origin.comparison);await writeFile(join(out,"consumer.py"),inputs.clients.consumer,{flag: "wx"});const result={schemaVersion: 1,product,verifier: p.verifier,sources: inputs.sources,provenance: {kind: "authenticated-repaired-producer",hosted: {run: p.run,job: p.job,attempt: 1},log: origin.log,comparison: origin.comparison,uploads},records};await save(join(out,"origin.json"),result);console.log("Authenticated both Python Rack ABIs and author routes "+hash(result));

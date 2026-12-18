/** @file Authenticate all eight actual cold compiler results and retain their exact package pairs once. No compiler runs here. */
import assert from "node:assert/strict";
import {copyFile,link,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {perlCheckedKinds,perlCheckedRoutes} from "./lib/perl-checked-original.mjs";
import {repairedPerlCheckedInputs,checkPerlCheckedCapture} from "./lib/repaired-perl-checked.mjs";
import {fetchRepairedPerlCheckedOrigin,perlCheckedRepairedProvenance,repairedPerlCheckedProducer as p} from "./lib/repaired-perl-checked-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockPerlChecked} from "./lib/stock-perl-checked.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedPerlCheckedInputs(cwd),out=resolve(destination),origin=fetchRepairedPerlCheckedOrigin(),hash=v=>sha256(canonicalJson(v)),save=(f,v)=>writeFile(f,canonicalJson(v),{flag: "wx"}),roots=new Set(),records={};await mkdir(out);await mkdir(join(out,"pool"));
for(const kind of perlCheckedKinds)for(const route of perlCheckedRoutes)
{
	const key=kind+"-"+route;records[key]=await withBoundedCandidateArchive(origin.uploads[key],null,256,async root=>{
		await assertTrialNames(root,["first","second","group.json","handoff"]);const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);const trials=[];for(const pass of ["first","second"])
		{
			const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json"]);const capture=await read(join(dir,"capture.json")),data=await read(join(dir,"data.json"));assert.deepEqual([capture.kind,capture.route,capture.pass],[kind,route,pass]);assert.deepEqual(data.receipt,receipt);trials.push({capture,data});
		}assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockPerlChecked(handoff,data,kind,route);for(const t of trials)checkPerlCheckedCapture(t.capture,t.data,opened,roots);const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: p.verifier,kind,route,sources: inputs.sources,perls: trials[0].capture.perls,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data),opened: hash(opened)}))});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[key]);assert.deepEqual(trials[0].capture.perls,trials[1].capture.perls);
		const folder=join(out,key),retained=join(folder,"handoff");await mkdir(join(retained,"archives"),{recursive: true});for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(handoff,name),join(retained,name));for(const pkg of receipt.packages)
		{
			const [a]=pkg.artifacts,pool=join(out,"pool",a.sha256+".tar.gz");try
			{await lstat(pool);}catch(e)
			{assert.equal(e.code,"ENOENT");await copyFile(join(handoff,a.path),pool);}assert.equal(sha256(await readFile(pool)),a.sha256);await link(pool,join(retained,a.path));
		}for(const [i,pass] of ["first","second"].entries())
		{const dir=join(folder,pass);await mkdir(dir);await save(join(dir,"data.json"),trials[i].data);await save(join(dir,"capture.json"),trials[i].capture);}await save(join(folder,"group.json"),group);return {group,trials,opened};
	});console.log("Authenticated repaired Perl checked "+key+" "+hash(records[key]));
}
assert.equal(roots.size,16);assert.equal(hash(Object.fromEntries(Object.entries(records).map(([key,v])=>[key,hash(v.group)]))),origin.comparison);const result={schemaVersion: 1,product,verifier: p.verifier,sources: inputs.sources,provenance: perlCheckedRepairedProvenance(origin),records};await save(join(out,"origin.json"),result);console.log("Authenticated eight real Perl checked cold compiler builds "+hash(result));

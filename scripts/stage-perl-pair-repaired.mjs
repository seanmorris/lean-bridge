/** @file Reopen all six full compiler captures and the actual semantic refusal, then retain the four exact repaired CPAN archives. */
import assert from "node:assert/strict";
import {copyFile,link,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pairRoutes as routes} from "./lib/candidate-perl-pair-replay.mjs";
import {repairedPerlPairInputs,checkPerlPairCapture,checkPerlPairRefusal,perlPairOpenedPins} from "./lib/repaired-perl-pair.mjs";
import {fetchRepairedPerlPairOrigin,perlPairRepairedProvenance,repairedPerlPairProducer as p} from "./lib/repaired-perl-pair-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {openStockPerlPair} from "./lib/stock-perl-pair.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedPerlPairInputs(cwd),out=resolve(destination),origin=fetchRepairedPerlPairOrigin(),hash=v=>sha256(canonicalJson(v)),save=(f,v)=>writeFile(f,canonicalJson(v),{flag: "wx"}),roots=new Set(),records={};await mkdir(out);await mkdir(join(out,"pool"));for(const route of routes)
{
	records[route]=await withBoundedCandidateArchive(origin.uploads[route],null,256,async root=>{
		await assertTrialNames(root,["first","second","group.json","handoff",...route==="reviewed-ir"?["refusal.json"]:[]]);const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);const trials=[];for(const pass of ["first","second"])
		{
			const dir=join(root,pass);await assertTrialNames(dir,["capture.json","data.json","raw-data.json"]);const capture=await read(join(dir,"capture.json")),data=await read(join(dir,"data.json")),{component,...raw}=data;assert.ok(component);assert.deepEqual(await read(join(dir,"raw-data.json")),raw);assert.deepEqual([capture.route,capture.pass],[route,pass]);assert.deepEqual(data.receipt,receipt);trials.push({capture,data});
		}assert.deepEqual(trials[0].data,trials[1].data);const data=trials[0].data,opened=await openStockPerlPair(handoff,data,route);assert.equal(hash(opened),perlPairOpenedPins[route]);for(const t of trials)checkPerlPairCapture(t.capture,t.data,opened,roots);let refusal;if(route==="reviewed-ir")
		{refusal=await read(join(root,"refusal.json"));checkPerlPairRefusal(refusal,roots);}const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: p.verifier,route,sources: inputs.sources,perls: trials[0].capture.perls,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data),opened: hash(opened)})),...refusal?{refusal: hash(refusal)}:{}});assert.deepEqual(group.trials.map(t=>t.semantic),origin.builds[route]);assert.deepEqual(trials[0].capture.perls,trials[1].capture.perls);const folder=join(out,route),retained=join(folder,"handoff");await mkdir(join(retained,"archives"),{recursive: true});for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json"])await copyFile(join(handoff,file),join(retained,file));for(const pkg of receipt.packages)
		{
			const [a]=pkg.artifacts,pool=join(out,"pool",a.sha256+".tar.gz");try
			{await lstat(pool);}catch(error)
			{assert.equal(error.code,"ENOENT");await copyFile(join(handoff,a.path),pool);}assert.equal(sha256(await readFile(pool)),a.sha256);await link(pool,join(retained,a.path));
		}for(const [i,pass]of ["first","second"].entries())
		{
			const dir=join(folder,pass);await mkdir(dir);await save(join(dir,"data.json"),trials[i].data);await save(join(dir,"capture.json"),trials[i].capture);const {component,...raw}=trials[i].data;assert.ok(component);await save(join(dir,"raw-data.json"),raw);
		}if(refusal)await save(join(folder,"refusal.json"),refusal);await save(join(folder,"group.json"),group);return {group,trials,opened,...refusal?{refusal}:{}};
	});console.log("Authenticated repaired full Perl host fields "+route+" "+hash(records[route]));
}
assert.equal(roots.size,14);assert.equal(hash(Object.fromEntries(Object.entries(records).map(([route,v])=>[route,hash(v.group)]))),origin.comparison);const result={schemaVersion: 1,product,verifier: p.verifier,sources: inputs.sources,provenance: perlPairRepairedProvenance(origin),records};await save(join(out,"origin.json"),result);console.log("Authenticated six Perl host-field cold builds and actual reordered-review refusal "+hash(result));

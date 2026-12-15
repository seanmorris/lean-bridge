/** @file Reinstall one earlier Tariff pair as a control; historical runs never qualify repaired positions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {compareTariffInstall,perlTariffControl} from "./lib/repaired-perl-tariff.mjs";
import {runTariffConsumer} from "./lib/repaired-perl-corpus-worker.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,route,config,mode,bins,out,saved,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
assert.ok(["ordinary","reviewed"].includes(route)&&perlProofConfigs.includes(config)&&perlProofModes.includes(mode));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const old=await perlTariffControl(),pin=old.hosted.uploads["first-"+route],a=JSON.parse(corpusApi("artifacts/"+pin.upload));
assert.deepEqual([a.id,a.digest,a.size_in_bytes,a.expired,a.workflow_run.id],[pin.upload,pin.digest,pin.bytes,false,old.hosted.run]);
const path=await realpath(bins),local=await withBoundedCandidateArchive(a,saved,200,root=>runTariffConsumer(cwd,root,config,mode,path,old.facts[route].receipt));
const proof=old.observations.find(v=>v.pass==="first"&&v.route===route&&v.configuration===config&&v.mode===mode);
for(const role of ["runtime","component"])assert.deepEqual([local.traces[role].archive,local.traces[role].operation],[proof.traces[role].archive,proof.traces[role].operation]);
const pinControl=old.hosted.uploads.control,control=JSON.parse(corpusApi("artifacts/"+pinControl.upload));
assert.deepEqual([control.id,control.digest,control.size_in_bytes,control.expired,control.workflow_run.id],[pinControl.upload,pinControl.digest,pinControl.bytes,false,old.hosted.run]);
await withBoundedCandidateArchive(control,null,16,async root=>{
	const bytes=await readFile(join(root,"first",route,config,mode,"report.json")),row=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(row));assert.equal(sha256(bytes),proof.report);
	compareTariffInstall(local,row,old.resolver.packages[route],old.facts[route].receipt);
});
await writeFile(out,canonicalJson({scope: "historical-stock-cpan-tariff-install",route,hosted: old.hosted,local}),{flag: "wx"});console.log(route,config,mode,"passed");

/** @file Stage only the verified shared runtime and three component archives for independent CPAN resolution. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {perlWorkerLane,repairedPerlWorkerLane,workerRoutes} from "./lib/candidate-perl-worker-replay.mjs";
import {inspectPerlWorkerPackage,perlWorkerInputs} from "./lib/candidate-perl-worker-contract.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const lane=repair?repairedPerlWorkerLane(+args.shift(),+args.shift()):perlWorkerLane,product=lane.artifactProduct??corpusCandidate;
const [checkout,destination,...extra]=args;assert.ok(checkout&&destination&&!extra.length);
const cwd=await realpath(checkout),output=resolve(destination),git=(...a)=>execFileSync("git",a,{cwd}),get=p=>git("show",product+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const original=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-workers.json",import.meta.url));assert.equal(sha256(original),"9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e");
const old=JSON.parse(original),{clients,inputs}=perlWorkerInputs(get);assert.deepEqual(inputs,old.inputs);
const {uploads,pins,log}=callbackUploads(lane,k=>k==="control"?"Retain CPAN installation traces and comparison":"Retain "+k.replace("-"," ")+" CPAN worker release",{peer: true});
if(!repair)assert.deepEqual([pins,sha256(log)],[old.hosted.uploads,old.log]);
await mkdir(output);const load=p=>import(pathToFileURL(join(cwd,p))),roles={},files={},record={product,hosted: {run: lane.run,job: lane.job,uploads: pins},roles,files,clients: {}};
for(const route of workerRoutes)await withBoundedCandidateArchive(uploads["first-"+route],null,210,async dir=>{
	const {fact}=await inspectPerlWorkerPackage(dir,route,load,get);if(!repair)assert.deepEqual(fact,old.packages[route]);
	for(const k of ["tree","review","sites"])assert.deepEqual(fact[k],old.packages[route][k]);roles[route]=fact;
	for(const [role,p] of Object.entries(fact.packs))
{
		if(role==="runtime"&&route!=="ordinary")
{assert.deepEqual(p,roles.ordinary.packs.runtime);continue;}
		const file=(role==="runtime"?"runtime":route)+".tar.gz";await copyFile(join(dir,p.artifact.path),join(output,file),constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);files[file]=p.archive;
}
});
for(const [file,bytes] of Object.entries(clients))
{await writeFile(join(output,file),bytes,{flag: "wx"});record.clients[file]=sha256(bytes);}
await writeFile(join(output,"source.json"),canonicalJson(record),{flag: "wx"});console.log("Staged exact worker packages and original Perl clients for "+product);

/** @file Recover the original reviewed CPAN worker contract or qualify all three repaired authors without building them. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkWorkerPerlAuthor} from "./lib/candidate-perl-worker-author.mjs";
import {perlWorkerKeys} from "./lib/candidate-perl-worker-cells.mjs";
import {inspectPerlWorkerPackage,perlWorkerInputs} from "./lib/candidate-perl-worker-contract.mjs";
import {perlWorkerLane,workerRoutes} from "./lib/candidate-perl-worker-replay.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const args=process.argv.slice(2),recover=args[0]==="--recover-review";if(recover)args.shift();
assert.equal(args.length,recover?2:1);const output=recover?resolve(args[1]):null,cwd=await realpath(args[0]);process.chdir(cwd);
const product=recover?corpusCandidate:workshopPackageProduct,git=(...a)=>execFileSync("git",a,{cwd}),get=f=>git("show",product+":"+f);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const prior=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-workers.json",import.meta.url));
assert.equal(sha256(prior),"9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e");const old=JSON.parse(prior);
assert.equal(perlWorkerKeys(old).length,20);const {inputs}=perlWorkerInputs(get);assert.deepEqual(inputs,old.inputs);
for(const [path,h] of Object.entries(inputs))assert.equal(sha256(await readFile(path)),h);
let review;
if(recover)
{
	const {uploads,pins,log,events}=callbackUploads(perlWorkerLane,k=>k==="control"?"Retain CPAN installation traces and comparison":"Retain "+k.replace("-"," ")+" CPAN worker release",{peer: true});
	assert.deepEqual([pins,sha256(log)],[old.hosted.uploads,old.log]);assert.deepEqual(events.filter(e=>e.startsWith("Verified all CPAN worker installations ")),["Verified all CPAN worker installations "+old.comparison]);
	for(const pass of ["first","second"])
	{
		const bytes=await withBoundedCandidateArchive(uploads[pass+"-reviewed"],null,210,async root=>{
			const {fact}=await inspectPerlWorkerPackage(root,"reviewed",load,get);assert.deepEqual(fact,old.packages.reviewed);
			const b=await readFile(join(root,"binding-ir.json")),e=JSON.parse(await readFile(join(root,"host-export-evidence.json")));
			assert.equal(await checkWorkerPerlAuthor("reviewed",b,e,get,inspectLeanProject),fact.tree);return b;
		});if(review)assert.deepEqual(review,bytes);else review=bytes;
	}
}else review=await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-worker-review.json",import.meta.url));
assert.equal(sha256(review),old.packages.reviewed.review);assert.equal(review.toString(),canonicalJson(JSON.parse(review)));
const {preparePerlWorkerProject}=await load("tests/helpers/perl-worker-project.mjs"),root=await mkdtemp(join(tmpdir(),"perl-worker-input-"));
try
{
	for(const route of workerRoutes)
	{
		const path=join(root,route),cfg=await preparePerlWorkerProject(path,route==="peer");await copyFile(join(cwd,"LICENSE"),join(path,"LICENSE"));
		if(route==="reviewed")
		{delete cfg.exports;await writeFile(join(path,"lean-bridge.exports.json"),canonicalJson(cfg));await writeFile(join(path,"public.binding-ir.json"),review,{flag: "wx"});}
		assert.equal((await inspectLeanProject(path)).sourceTreeSha256,old.packages[route].tree);
	}
}finally
{await rm(root,{recursive: true});}
if(recover)await writeFile(output,review,{flag: "wx"});console.log("Verified original CPAN clients, ordinary and peer projects, and the independently reviewed worker input; no repair coverage claimed");

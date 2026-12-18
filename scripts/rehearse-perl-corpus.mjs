/** @file Test the independent resolver on an authenticated original CPAN upload; never use it as repaired evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {perlCorpusReceipts,perlCorpusObservations} from "./lib/successor-perl-observations.mjs";
import {runCpanConsumer} from "./lib/repaired-perl-corpus-worker.mjs";
const [checkout,suite,route,configuration,mode,bins,out,saved,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length&&Object.hasOwn(perlCorpusReceipts,suite));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const [pin,id,zip]=perlCorpusReceipts[suite],raw=await readFile(new URL("../docs/evidence/successor-c601940/"+suite+"-hosted.json",import.meta.url));assert.equal(sha256(raw),pin);
const previous=JSON.parse(raw);perlCorpusObservations(suite,previous);const a=JSON.parse(corpusApi("artifacts/"+id));
assert.deepEqual([a.id,a.workflow_run.id,a.size_in_bytes,a.digest,a.expired],[id,previous.hosted.run,previous.hosted.bytes,"sha256:"+zip,false]);
const local=await withBoundedCandidateArchive(a,saved,280,async root=>{
	const value=runCpanConsumer(cwd,root,suite,route,configuration,mode,await realpath(bins),previous.comparison);
	assert.equal(value.caller,previous.caller);return value;
});
await writeFile(out,canonicalJson({scope: "historical-stock-cpan-control",suite,route,parent: pin,upload: id,local}),{flag: "wx"});console.log(suite+" "+route+" "+configuration+" "+mode+": historical component-only install passed");

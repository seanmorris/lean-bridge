/** @file Authenticate and replay the original finite generic and instance signature packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayDependentPackages} from "./lib/candidate-dependent-replay.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,id,dest,zip,...extra]=process.argv.slice(2);assert.ok(checkout && dest && !extra.length);
const suite="npm-specializations",{verifier}=fiveProducers[suite],cwd=await realpath(checkout),output=resolve(dest);
const git=(...xs)=>execFileSync("git",xs,{cwd}).toString().trim(),clean=()=>{assert.equal(git("rev-parse","HEAD"),candidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
const {a,lane,run,job,log,events}=fiveOriginal(suite,id);
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),comparison=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(comparison));
	const logged=events.filter(s=>/^[a-f0-9]{64} {2}\/.+\/specializations\/comparison\.json$/u.test(s));
	assert.equal(logged.length,1);assert.equal(logged[0].slice(0,64),sha256(raw));
	for(const route of ["ordinary-source","reviewed-ir"]) for(const pass of ["first","second"])
		assert.equal(events.filter(s=>s===route+" "+pass+": building closed Lean specializations").length,1);
	const replay=await replayDependentPackages(root,cwd,comparison,true);clean();
	const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const compact=canonicalJson({schemaVersion: 1,scope: "installed-"+suite,candidate,verifier,hosted,log: sha256(log),comparison: sha256(raw),...replay});
	await writeFile(output,compact,{flag: "wx"});console.log("npm-specializations replay: "+sha256(compact));
});

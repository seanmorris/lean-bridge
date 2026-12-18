/** @file Replay one original C/C++ or JVM record selection without materializing the other four uploads. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpath,writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { assertNativeFieldOrigin,jvmFieldOrigin,jvmFieldSteps,nativeFieldOrigin,nativeFieldSteps } from "./lib/candidate-native-field-origin.mjs";
import { replayNativeCollections,replayNativeNested } from "./lib/candidate-native-field-replay.mjs";

const [checkout,suite,out,zip,...extra]=process.argv.slice(2),jvm=Object.hasOwn(jvmFieldSteps,suite);
assert.ok((jvm || Object.hasOwn(nativeFieldSteps,suite)) && out && !extra.length);
const lane=jvm ? jvmFieldOrigin : nativeFieldOrigin;
const output=resolve(out),saved=zip && await realpath(zip),cwd=await realpath(checkout);process.chdir(cwd);
const git=(...a)=>execFileSync("git",a,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run);assert.equal(run.status,"completed","Wait for the selected record-field job to finish");
const job=api("jobs/"+lane.job),listing=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(listing.total_count,listing.artifacts.length);
assert.ok(listing.total_count<=5);const matches=listing.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(matches.length,1);
const a=api("artifacts/"+matches[0].id);assert.equal(a.id,matches[0].id);assertNativeFieldOrigin(suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
await withBoundedCandidateArchive(a,saved,256,async root=>{
	const data=suite==="jvm-collections" ? await (await import("./lib/candidate-jvm-field-replay.mjs")).replayJvmCollections(root,events,cwd)
		: jvm ? await (await import("./lib/candidate-jvm-nested-replay.mjs")).replayJvmNested(root,suite,events,cwd)
		: suite==="native-collections" ? await replayNativeCollections(root,events,git) : await replayNativeNested(root,suite,events,cwd);
	clean();const hosted={run: run.id,job: job.id,conclusion: job.conclusion,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
	const receipt=canonicalJson({schemaVersion: 1,scope: jvm ? "installed-jvm-fields" : "installed-native-fields",candidate: corpusCandidate,suite,verifier: lane.verifier,hosted,log: sha256(log),...data});
	await writeFile(output,receipt,{flag: "wx"});console.log(suite+" replay: "+sha256(receipt));
});

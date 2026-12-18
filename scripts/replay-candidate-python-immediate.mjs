/** @file Reopen all eight wheel handoffs and four original TAPs without executing code from any download. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {immediatePythonInputs} from "./lib/candidate-python-immediate.mjs";
import {inspectImmediateWheels} from "./lib/candidate-python-immediate-archive.mjs";
import {immediatePythonAuthor} from "./lib/candidate-python-immediate-author.mjs";
import {checkImmediateComparison,immediatePythonLane as lane,immediateWheelUploads,pythonFloors,routes} from "./lib/candidate-python-immediate-replay.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length,"Expected frozen checkout and new compact receipt path");
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),get=f=>git("show",corpusCandidate+":"+f),hash=x=>sha256(canonicalJson(x)),inputs=immediatePythonInputs(get);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
const {uploads,pins,events,log}=namedCandidateUploads(lane,immediateWheelUploads,k=>"Retain "+k+" CPython immediate iterator evidence");
const {c,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async dir=>{
	const b=await readFile(join(dir,"comparison.json")),c=JSON.parse(b),taps={};assert.equal(b.toString(),canonicalJson(c));
	for(const k of immediateWheelUploads.slice(1))taps[k]=await readFile(join(dir,k+".tap"),"utf8");
	assert.deepEqual(await nativeArtifactPaths(dir),["comparison.json",...Object.keys(taps).map(k=>k+".tap")].sort());
	return {c,comparison: checkImmediateComparison(c,inputs,taps,events)};
});
for(const floor of Object.keys(pythonFloors))for(const t of c.floors[floor])
{
	const k=floor+"-"+t.pass;await withBoundedCandidateArchive(uploads[k],null,210,async dir=>{
		const paths=[];for(const route of routes)
{
			const pack=join(dir,route),{fact}=await inspectImmediateWheels(pack,route,floor);assert.deepEqual(fact,t.facts[route]);
			const ir=await readFile(join(pack,"binding-ir.json")),e=JSON.parse(await readFile(join(pack,"host-export-evidence.json")));
			const author=await immediatePythonAuthor(route,ir,get,inspectLeanProject);assert.deepEqual(author,{tree: fact.tree,configuration: e.configurationSha256,review: e.reviewedSourceSha256});
			for(const f of ["binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256",...Object.values(fact.packs).map(p=>p.artifact.path)])paths.push(route+"/"+f);
}
		assert.deepEqual(await nativeArtifactPaths(dir),paths.sort());
	});console.log("Verified both original "+k+" release handoffs");
}
const compact=canonicalJson({
	schemaVersion: 1
	, scope: "installed-python-immediate"
	, candidate: corpusCandidate
	, verifier: lane.verifier
	, inputs
	, tools: c.tools
	, comparison
	, floors: Object.fromEntries(Object.entries(c.floors).map(([k,ts])=>[k,{facts: ts[0].facts,installs: ts[0].installs,builds: ts.map(t=>({pass: t.pass,tap: t.tap,facts: hash(t.facts),installs: hash(t.installs)}))}]))
	, hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins}
	, log: sha256(log)});
await writeFile(out,compact,{flag: "wx"});console.log("Verified original CPython immediate iterator installs: "+sha256(compact));

/** @file One authenticated archive at a time. Only Git inputs, original receipts and installed traces are inspected. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkWorkerPerlAuthor} from "./lib/candidate-perl-worker-author.mjs";
import {inspectPerlWorkerPackage,perlWorkerInputs} from "./lib/candidate-perl-worker-contract.mjs";
import {checkPerlWorkerReport,checkWorkerTraceFiles,perlWorkerLane,workerRoutes} from "./lib/candidate-perl-worker-replay.mjs";
import {repairedPerlWorkerLane} from "./lib/candidate-perl-worker-replay.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const lane=repair?repairedPerlWorkerLane(Number(args.shift()),Number(args.shift())):perlWorkerLane,product=lane.artifactProduct??corpusCandidate;
const [checkout,out,...extra]=args;assert.ok(checkout&&out&&!extra.length,"Expected frozen checkout and new compact receipt path");
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),get=p=>git("show",product+":"+p),load=p=>import(pathToFileURL(join(cwd,p)));
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const {inputs}=perlWorkerInputs(get),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {uploads,pins,events,log}=callbackUploads(lane,k=>k==="control"?"Retain CPAN installation traces and comparison":"Retain "+k.replace("-"," ")+" CPAN worker release",{peer: true});
const json=async p=>{const b=await readFile(p),x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x));return x;},hash=x=>sha256(canonicalJson(x));
const {c,comparison,rows}=await withBoundedCandidateArchive(uploads.control,null,16,async dir=>{
	const c=await json(join(dir,"comparison.json")),{locations,comparison}=checkPerlWorkerReport(c,inputs,events,lane),expected=["comparison.json"],rows=[];
	for(const l of locations)
{
		const {loc,row}=l,g=async name=>{const f=loc+"/"+name+".json";expected.push(f);return json(join(dir,f));};
		assert.deepEqual(await g("installed"),row);rows.push({...l,traces: await g("traces"),files: await g("files")});
}
	assert.deepEqual(await nativeArtifactPaths(dir),expected.sort());return {c,comparison,rows};
});
const opened={};for(const t of c.trials)for(const route of workerRoutes)
{
	const k=t.pass+"-"+route;
	opened[k]=await withBoundedCandidateArchive(uploads[k],null,210,async dir=>{
		const {fact,manifests,loader}=await inspectPerlWorkerPackage(dir,route,load,get);assert.deepEqual(fact,t.facts[route]);
		const tree=await checkWorkerPerlAuthor(route,await readFile(join(dir,"binding-ir.json")),await json(join(dir,"host-export-evidence.json")),get,inspectLeanProject);assert.equal(tree,fact.tree);
		if(repair)
{const b=c.captures.find(x=>x.pass===t.pass).builds.find(x=>x.route===route);assert.equal(b.binding,hashBindingIr(await json(join(dir,"binding-ir.json"))));}
		assert.deepEqual(await nativeArtifactPaths(dir),["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json",...Object.values(fact.packs).map(p=>p.artifact.path)].sort());
		return {manifests,loader};
	});console.log("Verified original "+k+" CPAN worker package and its frozen author inputs");
}
const observation=rows[0].row.cold,installs=[];for(const {loc,row,pass,route,traces,files} of rows)
{
	assert.deepEqual(row.cold,observation);
	const main=opened[pass+"-"+route],peer=opened[pass+"-peer"];checkWorkerTraceFiles(row,traces,files,{Runtime: main.manifests.runtime,Workshop: main.manifests.component,Peer: peer.manifests.component},{Workshop: main.loader,Peer: peer.loader});
	installs.push({loc,interpreter: row.interpreter.executableSha256,files: row.files,observation: hash(row.cold),original: hash(row),traces: hash(traces),evidence: row.evidence});
}
const compact=canonicalJson({
	schemaVersion: 1
	, candidate: product
	, verifier: lane.verifier
	, scope: repair?"repaired-cpan-worker-producer":"installed-cpan-workers"
	, inputs
	, tools: c.tools
	, dependencySet: hash(c.dependencies)
	, comparison
	, observation
	, packages: c.trials[0].facts
	, builds: c.trials.map(t=>({pass: t.pass,facts: hash(t.facts),installs: hash(t.installs)}))
	, installs
	, hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins}
	, log: sha256(log),...repair?{captures: c.captures}:{}});
await writeFile(out,compact,{flag: "wx"});console.log("Verified all CPAN worker originals and 96 installation traces: "+sha256(compact));

/** @file Verify the two Rack author routes in all four original ABI/build uploads without running downloaded code. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectPythonHostWheels} from "./lib/candidate-python-immediate-archive.mjs";
import {pythonFloors,passes,routes,immediateWheelUploads as keys} from "./lib/candidate-python-immediate-replay.mjs";
import {pythonHostFieldTitle,pythonHostFieldInputs,pythonHostWheels,pythonHostFieldAuthor,checkPythonHostFieldTrial} from "./lib/candidate-python-host-fields.mjs";
const [checkout,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length);const out=resolve(destination);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",corpusCandidate+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
const lane={
	tag: "python-host-fields"
	, run: 48335329159
	, job: 148414678503
	, verifier: "7405154520987abac87a964714250cc0452f7785"
	, workflow: "candidate-python-host-fields.yml"
	, title: "Install Rack host-object fields twice on both CPython ABIs"
	, setup: ["Check out the verifier","Check out the immutable Python producer","Verify immutable sources and prepare the producer"]
	, execution: "Exercise both independent builds on CPython 3.11 and 3.12"};
const {uploads,pins,events,log}=namedCandidateUploads(lane,keys,k=>"Retain "+k+" CPython host-record field evidence"),inputs=pythonHostFieldInputs(get);
const hash=x=>sha256(canonicalJson(x)),json=async file=>{const b=await readFile(file),x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x),file);return x;};
const {c,comparison,executions}=await withBoundedCandidateArchive(uploads.control,null,16,async dir=>{
	const c=await json(join(dir,"comparison.json")),paths=["comparison.json"],expected=[],executions={};
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,corpusCandidate,lane.verifier,inputs]);assert.deepEqual(Object.keys(c.tools),Object.keys(pythonFloors));assert.deepEqual(Object.keys(c.floors),Object.keys(pythonFloors));
	assert.notEqual(c.tools["311"].binary,c.tools["312"].binary);
	for(const [floor,version] of Object.entries(pythonFloors))
{
		const trials=c.floors[floor];assert.deepEqual(trials.map(t=>t.pass),passes);assert.equal(c.tools[floor].version,version);assert.match(c.tools[floor].binary,/^[a-f0-9]{64}$/u);
		for(const t of trials)
{
			const key=floor+"-"+t.pass;executions[key]={};const tap=await readFile(join(dir,key,"run.tap"),"utf8");checkCorpusTap(tap,pythonHostFieldTitle);assert.equal(sha256(tap),t.tap);paths.push(key+"/run.tap");
			for(const data of [t.facts,t.installs])assert.deepEqual(Object.keys(data),routes);
			for(const route of routes)
{
				const stem=key+"/"+route,report=await json(join(dir,stem+".execution.json")),receipt=await json(join(dir,stem+".package-set.json"));
				const fact=t.facts[route];assert.equal(hash(receipt),fact.receipt);assert.ok(tap.includes("# "+route+": "+fact.receipt));assert.equal(receipt.source.treeSha256,fact.tree);
				for(const p of receipt.packages)assert.deepEqual(p.artifacts,[fact.packs[p.role].artifact]);
				const proof=checkPythonHostFieldTrial({fact,installed: t.installs[route],report},inputs,route,floor,version);
				expected.push(stem+" verified installed Rack fields "+proof);paths.push(stem+".package-set.json",stem+".execution.json");
				executions[key][route]=hash(report);
}
			assert.notEqual(t.facts.ordinary.tree,t.facts.reviewed.tree);assert.notEqual(t.facts.ordinary.receipt,t.facts.reviewed.receipt);
}
		assert.deepEqual(trials[0].facts,trials[1].facts);assert.deepEqual(trials[0].installs,trials[1].installs);
}
	const comparison=hash(c);expected.push("Verified exact CPython Rack field packages "+comparison);
	assert.deepEqual(events.filter(s=>/^31[12]-(first|second)\/(ordinary|reviewed) verified installed Rack fields |^Verified exact CPython Rack field packages /u.test(s)),expected);
	assert.deepEqual(await nativeArtifactPaths(dir),paths.sort());return {c,comparison,executions};
});
for(const floor of Object.keys(pythonFloors))for(const t of c.floors[floor])
{
	const key=floor+"-"+t.pass;await withBoundedCandidateArchive(uploads[key],null,210,async dir=>{
		const paths=[];for(const route of routes)
{
			const folder=join(dir,route),{fact}=await inspectPythonHostWheels(folder,route,floor,pythonHostWheels);assert.deepEqual(fact,t.facts[route]);
			const tree=await pythonHostFieldAuthor(get,inspectLeanProject,route,route==="ordinary"?null:await readFile(join(folder,"binding-ir.json")));assert.equal(tree,fact.tree);
			for(const f of ["binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256",...Object.values(fact.packs).map(p=>p.artifact.path)])paths.push(route+"/"+f);
}assert.deepEqual(await nativeArtifactPaths(dir),paths.sort());
	});console.log("Verified both original Rack wheel sets for "+key);
}
const compact=canonicalJson({
	schemaVersion: 1
	, scope: "installed-python-host-fields"
	, candidate: corpusCandidate
	, verifier: lane.verifier
	, inputs
	, tools: c.tools
	, comparison
	, floors: Object.fromEntries(Object.entries(c.floors).map(([f,ts])=>[f,{facts: ts[0].facts,installs: ts[0].installs,builds: ts.map(t=>({pass: t.pass,tap: t.tap,executions: executions[f+"-"+t.pass],facts: hash(t.facts),installs: hash(t.installs)}))}]))
	, hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins}
	, log: sha256(log)});
await writeFile(out,compact,{flag: "wx"});console.log("Verified original CPython Rack fields: "+sha256(compact));

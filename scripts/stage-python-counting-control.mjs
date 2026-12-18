/** @file Reopen all eight original Counting wheel handoffs and retain only five unique prebuilt wheels. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,link,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {immediatePythonInputs} from "./lib/candidate-python-immediate.mjs";
import {inspectImmediateWheels} from "./lib/candidate-python-immediate-archive.mjs";
import {immediatePythonAuthor} from "./lib/candidate-python-immediate-author.mjs";
import {checkImmediateComparison,immediateWheelUploads} from "./lib/candidate-python-immediate-replay.mjs";
import {fetchPythonCountingOriginal,pythonCountingAbis,pythonCountingRoutes,pythonCountingOriginalHash} from "./lib/python-counting-original.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const git=(...a)=>execFileSync("git",a,{cwd}),get=f=>git("show",product+":"+f);assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const inputs=immediatePythonInputs(get);for(const [p,h] of Object.entries(inputs))assert.equal(sha256(await readFile(join(cwd,p))),h);const {old,uploads,events}=fetchPythonCountingOriginal(),out=resolve(destination),{inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs"))),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});await mkdir(out);await mkdir(join(out,"pool"));
const comparison=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),taps={};assert.equal(raw.toString(),canonicalJson(c));for(const key of immediateWheelUploads.slice(1))taps[key]=await readFile(join(root,key+".tap"),"utf8");assert.deepEqual(await nativeArtifactPaths(root),["comparison.json",...Object.keys(taps).map(k=>k+".tap")].sort());assert.equal(checkImmediateComparison(c,inputs,taps,events),old.comparison);return c;
}),pool=new Set();let review;
for(const abi of pythonCountingAbis)
{
	await mkdir(join(out,abi));for(const pass of ["first","second"])await withBoundedCandidateArchive(uploads[abi+"-"+pass],null,210,async root=>{
		const paths=[];for(const route of pythonCountingRoutes)
		{
			const handoff=join(root,route),{fact}=await inspectImmediateWheels(handoff,route,abi);assert.deepEqual(fact,old.floors[abi].facts[route]);assert.deepEqual(fact,comparison.floors[abi].find(t=>t.pass===pass).facts[route]);const raw=await readFile(join(handoff,"binding-ir.json")),ir=JSON.parse(raw),elaboration=JSON.parse(await readFile(join(handoff,"host-export-evidence.json"))),author=await immediatePythonAuthor(route,raw,get,inspectLeanProject);assert.deepEqual(author,{tree: fact.tree,configuration: elaboration.configurationSha256,review: elaboration.reviewedSourceSha256});if(review)assert.deepEqual(raw,review);else review=raw;
			const iterators=[["numbers","next","finish"],["checked","checkedNext","finish"],["units","nextUnit","writes"]].map(([open,next,close])=>({open: "Counting."+open,next: "Counting."+next,close: "Counting."+close})),configuration={schemaVersion: 1,modules: ["Counting"],nativeEffects: ["filesystem"],iterators,targets: {pypi: {name: "lean-counting",version: "1.0.0"}},...route==="ordinary"?{exports: ["Counting.counts",...iterators.map(i=>i.open)]}:{}};assert.equal(sha256(canonicalJson(configuration)),author.configuration);const receipt=JSON.parse(await readFile(join(handoff,"package-set-receipt.json"))),data={configuration,receipt,ir,elaboration};for(const f of ["binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))])paths.push(route+"/"+f);
			const folder=join(out,abi,route);if(pass==="first")
			{
				await mkdir(join(folder,"handoff/archives"),{recursive: true});for(const f of ["binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(handoff,f),join(folder,"handoff",f));for(const p of receipt.packages)for(const a of p.artifacts)
				{const file=join(out,"pool",a.sha256+".whl");if(!pool.has(a.sha256))
					{await link(join(handoff,a.path),file);pool.add(a.sha256);}assert.equal(sha256(await readFile(file)),a.sha256);await link(file,join(folder,"handoff",a.path));}await save(join(folder,"data.json"),data);
			}else assert.deepEqual(data,JSON.parse(await readFile(join(folder,"data.json"))));
		}assert.deepEqual(await nativeArtifactPaths(root),paths.sort());console.log("Authenticated original Counting "+abi+"/"+pass);
	});
}
assert.equal(pool.size,5);await writeFile(join(out,"Counting.binding-ir.json"),review,{flag: "wx"});for(const f of ["client.py","fork.py"])await writeFile(join(out,f),get("tests/fixtures/python-sync-iterator/"+f),{flag: "wx"});await save(join(out,"origin.json"),{schemaVersion: 1,product,verifier: old.verifier,acceptance: pythonCountingOriginalHash,hosted: old.hosted,log: old.log,comparison: old.comparison,inputs});

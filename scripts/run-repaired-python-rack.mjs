/** @file Capture eight actual cold Rack host-record builds and fresh rejected field-order reviews on both ABIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonRackAbis,pythonRackRoutes} from "./lib/python-rack-original.mjs";
import {capturePythonRackBuild,checkPythonRackRefusal,pythonRackBuildOptions,pythonRackVersions,repairedPythonRackInputs} from "./lib/repaired-python-rack.mjs";
import {openStockPythonRack} from "./lib/stock-python-rack.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedPythonRackInputs(cwd),hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
if(destination==="--preflight")
{
	for(const route of pythonRackRoutes)
	{const p=await inputs.prepare(route);await rm(p.directory,{recursive: true});}const negative=await inputs.prepareReordered();await rm(negative.directory,{recursive: true});console.log("Verified Rack host imports, independent reviewed fields, actual author snapshots and fresh changed-review snapshot.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const selected=JSON.parse(process.env.LEAN_BRIDGE_RACK_PYTHONS);assert.deepEqual(Object.keys(selected).sort(),pythonRackAbis);const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs"),{readVerifiedPackageSetReceipt}=await inputs.load("src/release/package-set-receipt.mjs"),out=resolve(destination),roots=new Set(),groups={};await mkdir(out);
for(const abi of pythonRackAbis)
{
	const python=await realpath(selected[abi]);assert.equal(execFileSync(python,["--version"],{encoding: "utf8"}).trim(),"Python "+pythonRackVersions[abi]);for(const route of pythonRackRoutes)
	{
		const key=abi+"-"+route,dir=join(out,key),trials=[],stable=[];let tool;await mkdir(dir);for(const pass of ["first","second"])
		{
			console.log(key+"/"+pass+": clean native Python Rack compiler build");const prepared=await inputs.prepare(route),output=join(prepared.directory,"release"),records=join(dir,pass);await mkdir(records);try
			{
				const options=pythonRackBuildOptions(prepared,abi,route,output,python),built=await buildCanonicalProject(options),data={configuration: prepared.configuration,imports: prepared.imports,importsSource: prepared.importsSource,manifest: await read(join(output,"native-release.json")),receipt: (await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")})).receipt,ir: await read(join(output,"binding-ir.json")),elaboration: await read(join(output,"host-export-evidence.json"))},capture=await capturePythonRackBuild(options,built,data,abi,route,pass,roots),opened=await openStockPythonRack(output,data,abi,route);if(tool)assert.deepEqual(capture.python,tool);else tool=capture.python;await save(join(records,"data.json"),data);await save(join(records,"capture.json"),capture);
				if(pass==="first")
				{await retainPackageSetEvidence(output,join(dir,"handoff"));for(const name of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(output,name),join(dir,"handoff",name));}else assert.deepEqual(data,stable[0]);stable.push(data);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(key+"/"+pass+" verified "+hash(data));
			}finally
			{await rm(prepared.directory,{recursive: true});}
		}
		let refusal=null;if(route==="reviewed")
		{
			const p=await inputs.prepareReordered(),output=join(p.directory,"rejected");try
			{
				const options={projectRoot: p.projectRoot,outputRoot: output,targets: ["pypi"],lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_PYTHON: python}};let error;try
				{await buildCanonicalProject(options);assert.fail("reordered Rack review produced a release");}catch(e)
				{assert.match(e.message,/Reviewed API differs/u);error={name: e.name,code: e.code??null,message: e.message};}await assert.rejects(lstat(output),{code: "ENOENT"});refusal={product,abi,route,author: sha256(await realpath(p.projectRoot)),output: sha256(output),targets: options.targets,cache: options.cache,python: tool,review: p.review,tree: p.tree,snapshot: p.lakeSnapshot.sha256,error,noRelease: true};checkPythonRackRefusal(refusal,roots);console.log("Rejected reordered Python Rack review "+abi+": "+hash(refusal));
			}finally
			{await rm(p.directory,{recursive: true});}
		}
		assert.equal(trials[0].opened,trials[1].opened);const group={product,verifier,abi,route,sources: inputs.sources,refusal,trials};await save(join(dir,"group.json"),group);groups[key]=hash(group);
	}
}
assert.equal(roots.size,20);console.log("Verified eight Python Rack builds and both fresh review refusals: "+hash(groups));

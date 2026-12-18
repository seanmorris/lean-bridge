/** @file Capture eight real cold Python iterator builds; installed consumer acceptance is a separate gate. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {pythonCountingAbis,pythonCountingRoutes} from "./lib/python-counting-original.mjs";
import {capturePythonCountingBuild,pythonCountingBuildOptions,pythonCountingVersions,repairedPythonCountingInputs} from "./lib/repaired-python-counting.mjs";
import {openStockPythonCounting} from "./lib/stock-python-counting.mjs";
import {checkCountingCompiledProtocols} from "./lib/python-counting-protocols.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const inputs=await repairedPythonCountingInputs(cwd),hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
if(destination==="--preflight")
{
	for(const route of pythonCountingRoutes)
	{const p=await inputs.prepare(route);await rm(p.directory,{recursive: true});}
	console.log("Verified Python-owned Counting review, exact source bytes, both author trees and actual Lake snapshots.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const selected=JSON.parse(process.env.LEAN_BRIDGE_COUNTING_PYTHONS);assert.deepEqual(Object.keys(selected).sort(),pythonCountingAbis);const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs"),{readVerifiedPackageSetReceipt}=await inputs.load("src/release/package-set-receipt.mjs"),out=resolve(destination),roots=new Set(),groups={};await mkdir(out);
for(const abi of pythonCountingAbis)
{
	const python=await realpath(selected[abi]);assert.equal(execFileSync(python,["--version"],{encoding: "utf8"}).trim(),"Python "+pythonCountingVersions[abi]);
	for(const route of pythonCountingRoutes)
	{
		const key=abi+"-"+route,dir=join(out,key),trials=[],stable=[];let protocols=null;await mkdir(dir);
		for(const pass of ["first","second"])
		{
			console.log(key+"/"+pass+": clean native Python Counting compiler build");const prepared=await inputs.prepare(route),output=join(prepared.directory,"release"),records=join(dir,pass);await mkdir(records);
			try
			{
				const options=pythonCountingBuildOptions(prepared,abi,route,output,python),built=await buildCanonicalProject(options),data={configuration: prepared.configuration,manifest: await read(join(output,"native-release.json")),receipt: (await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")})).receipt,ir: await read(join(output,"binding-ir.json")),elaboration: await read(join(output,"host-export-evidence.json"))},capture=await capturePythonCountingBuild(options,built,data,abi,route,pass,roots),opened=await openStockPythonCounting(output,data,abi,route);
				if(route==="reviewed"&&pass==="first")protocols=await checkCountingCompiledProtocols(cwd,prepared.projectRoot,data.elaboration,data.ir);await save(join(records,"data.json"),data);await save(join(records,"capture.json"),capture);if(pass==="first")
				{await retainPackageSetEvidence(output,join(dir,"handoff"));for(const name of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(output,name),join(dir,"handoff",name));}else assert.deepEqual(data,stable[0]);stable.push(data);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(key+"/"+pass+" verified "+hash(data));
			}finally
			{await rm(prepared.directory,{recursive: true});}
		}
		assert.equal(trials[0].opened,trials[1].opened);const group={product,verifier,abi,route,sources: inputs.sources,protocols,trials};await save(join(dir,"group.json"),group);groups[key]=hash(group);
	}
}
assert.equal(roots.size,16);console.log("Verified eight Python Counting compiler builds across both required ABIs: "+hash(groups));

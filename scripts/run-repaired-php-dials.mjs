/** @file Produce exact native PHP synchronous-iterator releases; independent installs are a separate gate. */
import assert from "node:assert/strict";
import {mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {repairedPhpDialsInputs,phpDialsBuildOptions,capturePhpDialsBuild} from "./lib/repaired-php-dials.mjs";
import {readPhpDialsZip} from "./lib/candidate-php-dials-archive.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await repairedPhpDialsInputs(cwd),hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
if(dest==="--preflight")
{
	for(const route of dialsRoutes)
	{const p=await inputs.prepare(route);await rm(p.directory,{recursive: true});}
	console.log("Verified native PHP Dials sources, independent review, both author trees and both Lake snapshots.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await inputs.load("src/release/package-set-receipt.mjs"),out=resolve(dest),roots=new Set(),groups={};await mkdir(out);
for(const route of dialsRoutes)
{
	const dir=join(out,route);await mkdir(dir);const trials=[],stable=[];
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean native PHP Dials compiler build");const p=await inputs.prepare(route),output=join(p.directory,"release"),records=join(dir,pass);await mkdir(records);
		try
		{
			const options=phpDialsBuildOptions(p,route,output),built=await buildCanonicalProject(options);
			const data={configuration: p.configuration,manifest: await read(join(output,"native-release.json")),receipt: (await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")})).receipt,ir: await read(join(output,"binding-ir.json")),elaboration: await read(join(output,"host-export-evidence.json"))};
			const capture=await capturePhpDialsBuild(options,built,data,route,pass,roots);await readPhpDialsZip(output,data.receipt,data.ir,data.elaboration);
			await save(join(records,"data.json"),data);await save(join(records,"capture.json"),capture);
			if(pass==="first")await retainPackageSetEvidence(output,join(dir,"handoff"));else assert.deepEqual(data,stable[0]);stable.push(data);
			trials.push({capture: hash(capture),semantic: hash(data)});console.log(route+"/"+pass+" verified "+hash(data));
		}finally
		{await rm(p.directory,{recursive: true});}
	}
	const group={product,verifier,route,sources: inputs.sources,trials};await save(join(dir,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);console.log("Verified native PHP Dials compiler builds: "+hash(groups));

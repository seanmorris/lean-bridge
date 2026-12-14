/** @file Build only: two disjoint Station host-record compiler invocations per author and host. */
import assert from "node:assert/strict";
import {copyFile,mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {stationLanes} from "./lib/candidate-station-fields.mjs";
import {stationArchive} from "./lib/candidate-station-field-archives.mjs";
import {repairedStationInputs,stationRoutes,stationBuildOptions,captureStationBuild} from "./lib/repaired-station-builds.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedStationInputs(cwd);
const hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag:"wx"});
if(dest==="--preflight"){
	for(const lane of ["php","ruby"])for(const route of stationRoutes){const p=await inputs.prepare(lane,route);await rm(p.directory,{recursive:true});}
	console.log("Verified both Station input inventories, four author trees and four Lake snapshots.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const ruby=await realpath(process.env.LEAN_BRIDGE_RUBY),{buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs");
const out=resolve(dest),roots=new Set(),groups={};await mkdir(out);
for(const lane of ["php","ruby"]){
	const base=join(out,lane);await mkdir(base);
	for(const route of stationRoutes){
		const dir=join(base,route);await mkdir(dir);const trials=[],stable=[];
		for(const pass of ["first","second"]){
			console.log(lane+"/"+route+"/"+pass+": clean Station field compiler build");const p=await inputs.prepare(lane,route),output=join(p.directory,"release"),record=join(dir,pass);await mkdir(record);
			try{
				const options=stationBuildOptions(p,lane,route,output),built=await buildCanonicalProject(options),view=pass==="first"?join(dir,"package"):join(p.directory,"package");await mkdir(view);
				const {receipt}=await retainPackageSetEvidence(output,join(view,"handoff"));
				for(const n of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(output,n),join(view,n));
				if(route==="reviewed")await copyFile(join(p.projectRoot,"public.binding-ir.json"),join(view,"public.binding-ir.json"));
				const {facts}=await stationArchive(lane,view,route,inputs.inputs[lane],ruby);
				const data={configuration:p.configuration,manifest:await read(join(output,"native-release.json")),receipt,ir:await read(join(view,"binding-ir.json")),elaboration:await read(join(view,"host-export-evidence.json")),archiveFacts:facts};
				const capture=await captureStationBuild(options,built,data,lane,route,pass,roots);await save(join(record,"data.json"),data);await save(join(record,"capture.json"),capture);
				if(pass==="second")assert.deepEqual(data,stable[0]);stable.push(data);trials.push({capture:hash(capture),semantic:hash(data)});console.log(lane+"/"+route+"/"+pass+" verified "+hash(data));
			}finally{await rm(p.directory,{recursive:true});}
		}
		const group={product,verifier,lane,route,inputs:inputs.inputs[lane],trials};await save(join(dir,"group.json"),group);groups[lane+"/"+route]=hash(group);
	}
}
assert.equal(roots.size,16);console.log("Verified Station field compiler builds: "+hash(groups));

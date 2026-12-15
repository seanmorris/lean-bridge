/** @file Build-only CPAN proof producer: independent installed executions are required before case credit. */
import assert from "node:assert/strict";
import {mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {repairedPerlProofInputs,repairedPerlProofRoutes,repairedPerlProofPins,perlProofBuildOptions} from "./lib/repaired-perl-proof-inputs.mjs";
import {checkRepairedPerlProofCapture} from "./lib/repaired-perl-proof-capture.mjs";
import {capturePacketBuild} from "./lib/repaired-perl-packet-builds.mjs";
import {perlProofConfigs,requireProofPerlVariants} from "./lib/candidate-perl-proof.mjs";
const [checkout,dest,perls,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const inputs=await repairedPerlProofInputs(cwd),{load,sources}=inputs,{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeEntryIntent}=await load("src/build/lake-entry-intent.mjs");
const hash=v=>sha256(canonicalJson(v)),read=async p=>JSON.parse(await readFile(p)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const prepare=async route=>{
	const p=await inputs.prepare(route),pin=repairedPerlProofPins[route];
	assert.equal(hash(p.configuration),pin.config);assert.equal((await inspectLeanProject(p.projectRoot)).sourceTreeSha256,pin.tree);
	p.lakeSnapshot=(await prepareLakeEntryIntent({projectRoot: p.projectRoot,purpose: "analysis",ownedGraphs: true})).lakeSnapshot;
	assert.equal(p.lakeSnapshot.sha256,pin.snapshot);return p;
};
if(dest==="--preflight")
{
	assert.equal(perls,undefined);for(const route of repairedPerlProofRoutes)
	{const p=await prepare(route);await rm(p.directory,{recursive: true});}
	console.log("Verified exact Perl proof sources, both author trees and both Lake snapshots.");process.exit(0);
}
assert.ok(perls);const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {assertDirectProofErasureNativeComponent,retainDirectProofErasureNativeComponent}=await load("tests/helpers/direct-proof-erasure-packages.mjs");
const {probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs"),{readVerifiedCpanPackage}=await load("src/release/cpan-package.mjs");
const bins=await realpath(perls),commands=Object.fromEntries(perlProofConfigs.map(c=>[c,join(bins,c,"bin/perl")])),tools={};
const out=resolve(dest);await mkdir(out);for(const c of perlProofConfigs)tools[c]=await probeCheckedRecordPerl(c,commands[c],out);
const environment={...nativeFixtureEnvironment(["perl"]),LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands))},roots=new Set(),groups={};
for(const route of repairedPerlProofRoutes)
{
	const dir=join(out,route);await mkdir(dir);const trials=[],stable=[];
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean four-ABI Perl proof build");const p=await prepare(route),output=join(p.directory,"release"),records=join(dir,pass);await mkdir(records);
		try
		{
			const options=perlProofBuildOptions(p,route,output,environment);
			const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			const manifest=await read(join(output,"native-release.json"));assert.deepEqual(built,{schemaVersion: 1,project: await realpath(p.projectRoot),output: await realpath(output),targets: ["cpan"],...manifest});
			const component=await assertDirectProofErasureNativeComponent(output),bytes=await readFile(join(output,"native/component/model.json")),model=JSON.parse(bytes);
			const receipt=(await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")})).receipt;
			const packages={};for(const role of ["runtime","component"])
			{
				const {manifest}=await readVerifiedCpanPackage(join(output,"packages",role));requireProofPerlVariants(manifest);packages[role]=manifest;
			}
			const data={configuration: p.configuration,manifest,receipt,model,component,packages};
			const capture={...await capturePacketBuild(options,built,product,route,pass,bytes,repairedPerlProofPins[route].tree),manifest: hash(manifest),snapshot: repairedPerlProofPins[route].snapshot,component: component.nativeComponentReceiptSha256};
			checkRepairedPerlProofCapture(capture,data,roots);await retainDirectProofErasureNativeComponent(records,0,output,"native","native");
			await save(join(records,"data.json"),data);await save(join(records,"capture.json"),capture);
			if(pass==="first")await retainPackageSetEvidence(output,join(dir,"handoff"));else assert.deepEqual(data,stable[0]);stable.push(data);
			const semantic=hash(data);trials.push({capture: hash(capture),semantic});console.log(route+"/"+pass+" verified "+semantic);
		}finally
		{await rm(p.directory,{recursive: true});}
	}
	const group={product,verifier,route,sources,tools,trials};await save(join(dir,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);console.log("Verified four-ABI Perl proof builds: "+hash(groups));

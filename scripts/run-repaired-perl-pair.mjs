/** @file Build both full Perl Gauge authors and Inspector twice, then reject a fresh reordered-field review. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {probeCheckedRecordPerl} from "../tests/helpers/checked-record-perl-install.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {pairRoutes as routes} from "./lib/candidate-perl-pair-replay.mjs";
import {openStockPerlPair,readStockPerlPairComponent} from "./lib/stock-perl-pair.mjs";
import {repairedPerlPairInputs,capturePerlPairBuild,checkPerlPairRefusal,perlPairOpenedPins,perlPairSourceRecipe,perlPairRefusalPins} from "./lib/repaired-perl-pair.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedPerlPairInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});assert.equal(hash(inputs.sources),perlPairSourceRecipe);for(const route of routes)
{const p=await inputs.prepare(route);await p.cleanup();}const negative=await inputs.prepareReordered();try
{assert.deepEqual({review: negative.review,tree: negative.tree,snapshot: negative.lakeSnapshot.sha256},perlPairRefusalPins);}finally
{await negative.cleanup();}if(destination==="--preflight")
{console.log("Verified original Perl host-field authors, actual Lake captures and reordered-review inputs "+hash(inputs.sources));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/native compilation runs only in the fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"perl-pair-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const commands=await Promise.all(perlProofConfigs.map(c=>realpath(join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")))),perls=[];for(const [i,command]of commands.entries())
{const p=await probeCheckedRecordPerl(perlProofConfigs[i],command,cwd);perls.push({configuration: p.configuration,command: sha256(command),sha256: p.executableSha256,identity: p.identity});}const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),environment={...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(commands),LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: "2.38",LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR: "2.38"},roots=new Set(),groups={};await mkdir(out);
for(const route of routes)
{
	const folder=join(out,route);await mkdir(folder);const trials=[];let first,refusal;for(const pass of ["first","second"])
	{
		const p=await inputs.prepare(route),dir=join(folder,pass);await mkdir(dir);try
		{
			console.log(route+"/"+pass+": clean native Perl host-field compiler build");const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["cpan"],lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null},environment},built=await buildCanonicalProject(options),read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},base={configuration: p.configuration,manifest: await read("native-release.json"),receipt: await read("package-set-receipt.json"),api: await read("binding-ir.json"),evidence: await read("host-export-evidence.json")};await save(join(dir,"raw-data.json"),base);await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")});if(!first)
			{
				const handoff=join(folder,"handoff");await retainPackageSetEvidence(options.outputRoot,handoff);for(const name of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(options.outputRoot,name),join(handoff,name));
			}const data={...base,component: await readStockPerlPairComponent(options.outputRoot,base.receipt,route)};await save(join(dir,"data.json"),data);const opened=await openStockPerlPair(options.outputRoot,data,route),capture=await capturePerlPairBuild(options,built,data,opened,route,pass,perls,roots);assert.equal(hash(opened),perlPairOpenedPins[route]);if(first)assert.deepEqual({data,opened},first);else first={data,opened};await save(join(dir,"capture.json"),capture);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(route+"/"+pass+" verified "+hash(data));
		}catch(error)
		{await save(join(dir,"failure.json"),{name: error.name,code: error.code??null,message: error.message,stack: String(error.stack).slice(0,12000),stdout: String(error.details?.stdout??"").slice(-12000),stderr: String(error.details?.stderr??"").slice(-12000)});throw error;}finally
		{await p.cleanup();}
	}
	if(route==="reviewed-ir")
	{
		const p=await inputs.prepareReordered(),outputRoot=join(p.temporary,"release"),options={projectRoot: p.projectRoot,outputRoot,targets: ["cpan"],lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null},environment};try
		{
			let failure,unexpected;try
			{unexpected=await buildCanonicalProject(options);}catch(error)
			{failure={name: error.name,code: error.code,message: error.message};}let noRelease;try
			{await lstat(outputRoot);noRelease=false;}catch(error)
			{assert.equal(error.code,"ENOENT");noRelease=true;}if(noRelease)await assert.rejects(lstat(outputRoot),{code: "ENOENT"});else
			{
				await save(join(folder,"unexpected-review-build.json"),{returned: unexpected??null,failure: failure??null});const handoff=join(folder,"unexpected-review-handoff");await retainPackageSetEvidence(outputRoot,handoff);for(const name of ["native-release.json","binding-ir.json","host-export-evidence.json"])await copyFile(join(outputRoot,name),join(handoff,name));
			}refusal={product,route,author: sha256(await realpath(p.projectRoot)),output: sha256(resolve(outputRoot)),targets: options.targets,cache: options.cache,review: p.review,tree: p.tree,snapshot: p.lakeSnapshot.sha256,error: failure??null,noRelease};await save(join(folder,"refusal.json"),refusal);checkPerlPairRefusal(refusal,roots);console.log("Reordered Perl host-field review refused "+hash(refusal));
		}finally
		{await p.cleanup();}
	}const group={product,verifier,route,sources: inputs.sources,perls,trials,...refusal?{refusal: hash(refusal)}:{}};await save(join(folder,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,14);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);console.log("Verified six Perl host-field cold builds and reordered review refusal: "+hash(groups));

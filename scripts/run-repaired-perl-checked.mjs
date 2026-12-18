/** @file Build both full Perl callback suites twice, capturing real four-ABI CPAN archives and source/return identities. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {probeCheckedRecordPerl} from "../tests/helpers/checked-record-perl-install.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {perlCheckedKinds,perlCheckedRoutes} from "./lib/perl-checked-original.mjs";
import {perlCheckedContracts} from "./lib/perl-checked-contract.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {repairedPerlCheckedInputs,capturePerlCheckedBuild,perlCheckedOpenedPins} from "./lib/repaired-perl-checked.mjs";
import {openStockPerlChecked} from "./lib/stock-perl-checked.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedPerlCheckedInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});for(const kind of perlCheckedKinds)for(const route of perlCheckedRoutes)
{const p=await inputs.prepare(kind,route);await p.cleanup();}if(destination==="--preflight")
{console.log("Verified repaired Perl checked input recipe "+hash(inputs.sources));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/native compilation runs only in the fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"perl-checked-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const commands=await Promise.all(perlProofConfigs.map(c=>realpath(join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")))),perls=[];for(const [i,command] of commands.entries())
{const p=await probeCheckedRecordPerl(perlProofConfigs[i],command,cwd);perls.push({configuration: p.configuration,command: sha256(command),sha256: p.executableSha256,identity: p.identity});}const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),contracts=perlCheckedContracts(),roots=new Set(),groups={};await mkdir(out);
for(const kind of perlCheckedKinds)for(const route of perlCheckedRoutes)
{
	const key=kind+"-"+route,folder=join(out,key);await mkdir(folder);const trials=[];let first;for(const pass of ["first","second"])
	{
		const p=await inputs.prepare(kind,route);try
		{
			console.log(key+"/"+pass+": clean native Perl checked compiler build");const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["cpan"],cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(commands),LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: "2.38",LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR: "2.38"}},built=await buildCanonicalProject(options),read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},data={configuration: p.configuration,manifest: await read("native-release.json"),model: await read("native/component/model.json"),component: await read("native/component/native-component.json"),receipt: await read("package-set-receipt.json")};await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")});const opened=await openStockPerlChecked(options.outputRoot,data,kind,route),capture=await capturePerlCheckedBuild(options,built,data,opened,kind,route,pass,perls,roots);assert.equal((await inspectLeanProject(p.projectRoot)).sourceTreeSha256,contracts[kind].authors[route].tree);assert.equal(hash(opened),perlCheckedOpenedPins[key]);if(first)assert.deepEqual({data,opened},first);else
			{first={data,opened};await retainPackageSetEvidence(options.outputRoot,join(folder,"handoff"));}const dir=join(folder,pass);await mkdir(dir);await save(join(dir,"data.json"),data);await save(join(dir,"capture.json"),capture);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(key+"/"+pass+" verified "+hash(data));
		}finally
		{await p.cleanup();}
	}const group={product,verifier,kind,route,sources: inputs.sources,perls,trials};await save(join(folder,"group.json"),group);groups[key]=hash(group);
}
assert.equal(roots.size,16);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);console.log("Verified eight Perl checked cold builds on four ABIs: "+hash(groups));

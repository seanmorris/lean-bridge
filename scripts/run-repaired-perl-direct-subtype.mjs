/** @file Build both original twelve-export StructuralSubtypes authors twice with cold caches and every real Perl ABI. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {probeCheckedRecordPerl} from "../tests/helpers/checked-record-perl-install.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {openStockPerlDirectSubtype,perlDirectSubtypeContracts,perlDirectSubtypeOpenedPins} from "./lib/stock-perl-direct-subtype.mjs";
import {repairedPerlDirectSubtypeInputs,capturePerlDirectSubtypeBuild,perlDirectSubtypeRoutes as routes} from "./lib/repaired-perl-direct-subtype.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedPerlDirectSubtypeInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});for(const route of routes)
{const p=await inputs.prepare(route);await p.cleanup();}if(destination==="--preflight")
{console.log("Verified repaired full Perl direct Subtype inputs "+hash(inputs.sources));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/native compilation runs only in the fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"perl-direct-subtype-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const commands=await Promise.all(perlProofConfigs.map(c=>realpath(join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")))),perls=[];for(const [i,command] of commands.entries())
{const p=await probeCheckedRecordPerl(perlProofConfigs[i],command,cwd);perls.push({configuration: p.configuration,command: sha256(command),sha256: p.executableSha256,identity: p.identity});}const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),contracts=perlDirectSubtypeContracts(),roots=new Set(),groups={};await mkdir(out);
for(const route of routes)
{
	const folder=join(out,route);await mkdir(folder);const trials=[];let first;for(const pass of ["first","second"])
	{
		const p=await inputs.prepare(route),dir=join(folder,pass);await mkdir(dir);try
		{
			console.log(route+"/"+pass+": clean native Perl direct Subtype compiler build");const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["cpan"],cache: {policy: "off",directory: null},environment: {...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(commands),LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: "2.38",LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR: "2.38"}},built=await buildCanonicalProject(options),read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},data={configuration: p.configuration,manifest: await read("native-release.json"),model: await read("native/component/model.json"),component: await read("native/component/native-component.json"),receipt: await read("package-set-receipt.json"),review: inputs.review};await save(join(dir,"data.json"),data);await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")});if(!first)await retainPackageSetEvidence(options.outputRoot,join(folder,"handoff"));const opened=await openStockPerlDirectSubtype(options.outputRoot,data,route),capture=await capturePerlDirectSubtypeBuild(options,built,data,opened,route,pass,perls,roots);assert.equal(hash(opened),perlDirectSubtypeOpenedPins[route]);assert.equal((await inspectLeanProject(p.projectRoot)).sourceTreeSha256,contracts.releases[route].tree);if(first)assert.deepEqual({data,opened},first);else first={data,opened};await save(join(dir,"capture.json"),capture);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(route+"/"+pass+" verified "+hash(data));
		}catch(error)
		{await save(join(dir,"failure.json"),{name: error.name,message: error.message,stack: String(error.stack).slice(0,12000)});throw error;}finally
		{await p.cleanup();}
	}const group={product,verifier,route,sources: inputs.sources,perls,trials};await save(join(folder,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);console.log("Verified four Perl direct Subtype cold builds on four ABIs: "+hash(groups));

/** @file Build both complete synchronous Perl iterator authors twice on hosted CPUs only and retain actual compiler observations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {retainPackageSetEvidence} from "../tests/helpers/package-set.mjs";
import {probeCheckedRecordPerl} from "../tests/helpers/checked-record-perl-install.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes as routes} from "./lib/candidate-dials.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {openStockPerlCursor,readStockPerlCursorComponent,perlCursorContracts} from "./lib/stock-perl-cursor.mjs";
import {repairedPerlCursorInputs,capturePerlCursorBuild,perlCursorSourceRecipe} from "./lib/repaired-perl-cursor.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedPerlCursorInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(path,value)=>writeFile(path,canonicalJson(value),{flag: "wx"});assert.equal(hash(inputs.sources),perlCursorSourceRecipe);for(const route of routes)
{const p=await inputs.prepare(route);await p.cleanup();}if(destination==="--preflight")
{console.log("Verified full original Perl leased-iterator authors and actual dependency snapshots "+hash(inputs.sources));process.exit(0);}assert.equal(process.env.GITHUB_ACTIONS,"true","Lean/native compilation runs only in the fresh hosted checkout");assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));const out=resolve(destination);assert.equal(out,join(process.env.GITHUB_WORKSPACE,"perl-cursor-builds"));const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const commands=await Promise.all(perlProofConfigs.map(c=>realpath(join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")))),perls=[];for(const [i,command]of commands.entries())
{const p=await probeCheckedRecordPerl(perlProofConfigs[i],command,cwd);perls.push({configuration: p.configuration,command: sha256(command),sha256: p.executableSha256,identity: p.identity});}const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),environment={...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(commands),LEAN_BRIDGE_NATIVE_TEST_GLIBC_FLOOR: "2.38",LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR: "2.38"},roots=new Set(),groups={};await mkdir(out);
for(const route of routes)
{
	const folder=join(out,route);await mkdir(folder);const trials=[];let first;for(const pass of ["first","second"])
	{
		const p=await inputs.prepare(route),dir=join(folder,pass);await mkdir(dir);const options={projectRoot: p.projectRoot,outputRoot: join(p.temporary,"release"),targets: ["cpan"],lakeSnapshot: p.lakeSnapshot,cache: {policy: "off",directory: null},environment};try
		{
			console.log(route+"/"+pass+": clean native Perl iterator compiler build");const built=await buildCanonicalProject(options),read=async name=>{const raw=await readFile(join(options.outputRoot,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},base={configuration: p.configuration,manifest: await read("native-release.json"),receipt: await read("package-set-receipt.json"),api: await read("binding-ir.json"),evidence: await read("host-export-evidence.json")};await save(join(dir,"raw-data.json"),base);await readVerifiedPackageSetReceipt({receiptPath: join(options.outputRoot,"package-set-receipt.json")});const handoff=first?join(p.temporary,"inspect-handoff"):join(folder,"handoff");await retainPackageSetEvidence(options.outputRoot,handoff);for(const name of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(options.outputRoot,name),join(handoff,name));await copyFile(join(p.projectRoot,"lean-bridge.exports.json"),join(handoff,"lean-bridge.exports.json"));if(route==="reviewed-ir")await copyFile(join(p.projectRoot,"dials.binding-ir.json"),join(handoff,"dials.binding-ir.json"));const data={...base,component: await readStockPerlCursorComponent(options.outputRoot,base.receipt)};await save(join(dir,"data.json"),data);const opened=await openStockPerlCursor(handoff,data,route),capture=await capturePerlCursorBuild(options,built,data,opened,route,pass,perls,roots);assert.equal(hash(opened),perlCursorContracts().metadata[route].opened);if(first)assert.deepEqual({data,opened},first);else first={data,opened};await save(join(dir,"capture.json"),capture);trials.push({capture: hash(capture),semantic: hash(data),opened: hash(opened)});console.log(route+"/"+pass+" verified "+hash(data));
		}catch(error)
		{
			await save(join(dir,"failure.json"),{name: error.name,code: error.code??null,message: error.message,stack: String(error.stack).slice(0,12000),stdout: String(error.details?.stdout??"").slice(-12000),stderr: String(error.details?.stderr??"").slice(-12000)});try
			{
				await lstat(options.outputRoot);const retained=join(dir,"failure-handoff");await retainPackageSetEvidence(options.outputRoot,retained);for(const name of ["native-release.json","binding-ir.json","host-export-evidence.json"])await copyFile(join(options.outputRoot,name),join(retained,name));await save(join(retained,"lean-bridge.exports.json"),p.configuration);if(route==="reviewed-ir")await copyFile(join(p.projectRoot,"dials.binding-ir.json"),join(retained,"dials.binding-ir.json"));
			}catch(retentionError)
			{await save(join(dir,"retention-error.json"),{name: retentionError.name,code: retentionError.code??null,message: retentionError.message});}throw error;
		}finally
		{await p.cleanup();}
	}const group={product,verifier,route,sources: inputs.sources,perls,trials};await save(join(folder,"group.json"),group);groups[route]=hash(group);
}
assert.equal(roots.size,8);assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);console.log("Verified four complete Perl iterator cold builds on four ABIs: "+hash(groups));

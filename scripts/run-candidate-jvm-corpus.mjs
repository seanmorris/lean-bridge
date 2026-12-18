/** @file Run the candidate's named package tests twice and retain their installed handoffs. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,mkdtemp,open,readFile,realpath,rename,rm,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate,successorNpmProduct } from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {cargoCorpusInputs,reinstallCargoRelease} from "./lib/repaired-cargo-corpus.mjs";
import {replayRubyInstall} from "./lib/repaired-ruby-corpus.mjs";
import {replayPythonInstall} from "./lib/repaired-python-corpus.mjs";
import {retainJvmSecondByReference} from "./lib/repaired-jvm-shared-archives.mjs";
import { stageObservedPackageTest } from "./lib/candidate-handoff-observer.mjs";
import { checkJvmCorpusBuild,jvmContainerFixtures,jvmFieldFixtures,jvmFieldSuites,jvmFixtures } from "./lib/candidate-jvm-corpus.mjs";
import { checkNugetBuild,nugetFixtures,nugetPacketFixtures } from "./lib/candidate-nuget-corpus.mjs";
import { checkRustBuild,rustFixtures } from "./lib/candidate-rust-corpus.mjs";
import { checkRubyBuild,rubyFixtures } from "./lib/candidate-ruby-corpus.mjs";
import { runRubyCallableRelocation } from "./lib/candidate-ruby-relocation.mjs";
import { checkPythonBuild,pythonFixtures } from "./lib/candidate-python-corpus.mjs";
import { runPythonCorpusRelocation } from "./lib/candidate-python-relocation.mjs";

const [candidateDir,dest,lane="jvm-corpus",mode,...extra] = process.argv.slice(2);
const repair=mode==="--repair",fieldCorpus=lane==="jvm-field-corpus",coldClr=repair&&["clr-packet-aliases","clr-packet-variants"].includes(lane);
assert.ok(!fieldCorpus||repair);assert.ok(!mode||coldClr||(repair&&["dotnet-corpus","jvm-corpus","jvm-field-corpus","rust-corpus","ruby-corpus","python-corpus"].includes(lane))||(mode==="--successor"&&["jvm-corpus","jvm-fields","jvm-packet-aliases","jvm-packet-variants","dotnet-corpus","rust-corpus","python-corpus","ruby-corpus"].includes(lane)));
const product=repair?workshopPackageProduct:mode?successorNpmProduct:corpusCandidate;
const suites={
	"jvm-corpus": ["jvm",jvmFixtures,checkJvmCorpusBuild]
	, "jvm-field-corpus": ["jvm",jvmFieldSuites,checkJvmCorpusBuild]
	, "jvm-fields": ["jvm",jvmFieldFixtures,checkJvmCorpusBuild]
	, "jvm-packet-aliases": ["jvm",{aliases: jvmContainerFixtures.aliases},checkJvmCorpusBuild]
	, "jvm-packet-variants": ["jvm",{variants: jvmContainerFixtures.variants},checkJvmCorpusBuild]
	, "jvm-structured": ["jvm",jvmFixtures,checkJvmCorpusBuild]
	, "dotnet-corpus": ["dotnet",nugetFixtures,checkNugetBuild]
	, "clr-packet-aliases": ["dotnet",{aliases: nugetPacketFixtures.aliases},checkNugetBuild]
	, "clr-packet-variants": ["dotnet",{variants: nugetPacketFixtures.variants},checkNugetBuild]
	, "rust-corpus": ["rust",rustFixtures,checkRustBuild]
	, "ruby-corpus": ["ruby",rubyFixtures,checkRubyBuild]
	, "python-corpus": ["python",pythonFixtures,checkPythonBuild]
};
assert.ok(candidateDir && dest && !extra.length && Object.hasOwn(suites,lane));
const [target,fixtures,checkBuild]=suites[lane];
const packets=/^(?:jvm|clr)-packet-/u.test(lane);
const cwd = await realpath(candidateDir), output = resolve(dest);
const git = (...args)=>execFileSync("git",args,{cwd});
const clean = ()=>assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
assert.equal(git("rev-parse","HEAD").toString().trim(),product); clean();
await mkdir(output);
const results = {}, failures = [];
const compilerRoots=new Set();
for(const [fixture,[flag]] of Object.entries(fixtures))
{
	if(lane==="jvm-structured" && fixture!=="structured-callables") continue;
	for(const pass of ["first","second"])
	{
		const folder = join(output,fixture,pass), tmp = await mkdtemp(join(tmpdir(),"lb-jvm-corpus-"));
		try
		{
			await mkdir(folder,{recursive: true});
			const namedExample=lane==="jvm-structured"||(mode&&lane==="jvm-corpus"&&fixture==="structured-callables");
			const locked=fieldCorpus?fixture==="collections":repair&&target==="jvm"?"repaired-corpus":mode==="--successor"&&lane==="jvm-fields";
			const relative = target+"-"+fixture+".test.mjs", test = await stageObservedPackageTest(cwd,relative,tmp,folder,namedExample,"native",locked,coldClr?pass:null);
			const input = git("show",product+":tests/"+relative);
			assert.deepEqual(await readFile(test),input);
			await writeFile(join(folder,"test.sha256"),sha256(input)+"\n",{flag: "wx"});
			const originalReport = join(cwd,"build",fixture,target+".json");
			await assert.rejects(access(originalReport),{code: "ENOENT"});
			const fd = await open(join(folder,"run.tap"),"wx");
			try
			{
				console.log(fixture,pass,"started");
				if(packets) console.log("packet/"+pass+": installed "+fixture+" callers");
				execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",test],{
					cwd
					, env: {...process.env,TMPDIR: tmp,["LEAN_BRIDGE_"+target.toUpperCase()+"_"+flag+"_TEST"]: "1"}
					, stdio: ["ignore",fd.fd,fd.fd]
				});
			}
			finally
			{
				await fd.close();
			}
			await rename(originalReport,join(folder,"report.json"));
			if(target==="ruby" && fixture==="callables") await runRubyCallableRelocation(cwd,folder);
			if(target==="python" && fixture!=="structured-callables") await runPythonCorpusRelocation(cwd,folder,fixture);
			const rows = await checkBuild(folder,fixture);
			if(coldClr)
			{
				const {checkColdPacketPass}=await import("./lib/repaired-clr-packet-builds.mjs");
				await checkColdPacketPass(folder,pass,rows,compilerRoots);
			}
			if(repair&&["python","ruby"].includes(target)&&pass==="first")
			{
				const installs={},replay=target==="python"?replayPythonInstall:replayRubyInstall;
				for(const row of rows)installs[row.path]=replay(cwd,fixture,join(folder,row.path),row);
				const raw=canonicalJson(installs);await writeFile(join(folder,"by-name.json"),raw,{flag: "wx"});
				console.log(fixture+" named "+(target==="python"?"pip":"RubyGems")+" releases "+sha256(raw));
			}
			if(repair&&target==="rust"&&pass==="first")
			{
				const installs={},inputs=cargoCorpusInputs(fixture,p=>git("show",product+":"+p).toString());
				for(const row of rows)installs[row.path]=await reinstallCargoRelease({suite: fixture,row,dir: join(folder,row.path),...inputs});
				const raw=canonicalJson(installs);await writeFile(join(folder,"by-name.json"),raw,{flag: "wx"});
				console.log(fixture+" named Cargo releases "+sha256(raw));
			}
			if(packets) console.log("packet/"+pass+" verified "+sha256(canonicalJson(rows)));
			if(pass==="first") results[fixture] = rows;
			else
			{
				assert.deepEqual(rows,results[fixture],"Relocated builds disagree for "+fixture);
				if(repair&&target==="jvm")console.log(fixture+" second shared original archives "+await retainJvmSecondByReference(join(output,fixture),fixture,rows));
				// Keep both receipts and reports. Only collapse already verified, identical
				// archives in this job's own second evidence directory.
				if(target!=="jvm"&&!packets) for(const row of rows) await unlink(join(folder,row.path,"handoff",row.archive.path));
			}
		}
		catch(error)
		{
			const tail = await readFile(join(folder,"run.tap"),"utf8").catch(()=>"");
			console.error(fixture,pass,error.message,tail.slice(-6000));
			failures.push(fixture+"/"+pass+": "+error.message);
			break;
		}
		finally
		{
			await rm(tmp,{recursive: true,force: true});
		}
	}
}
clean();
assert.equal(git("rev-parse","HEAD").toString().trim(),product);
const comparison=canonicalJson({candidate: product,verifier: process.env.GITHUB_SHA,results,failures});
await writeFile(join(output,"comparison.json"),comparison,{flag: "wx"});
if(failures.length) throw Error(failures.join("\n"));
if(lane==="jvm-fields") console.log("jvm-collections checked: "+sha256(comparison));
if(packets) console.log(lane+" checked: "+sha256(comparison));

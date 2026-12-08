/** @file Build both author paths twice for each of five original C-family suites in one serial hosted job. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,mkdtemp,open,readFile,realpath,rename,rm,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { stageObservedPackageTest } from "./lib/candidate-handoff-observer.mjs";
import { checkCFamilyBuild,nativeCorpusSuites } from "./lib/candidate-c-family-corpus.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [candidate,dest,...extra]=process.argv.slice(2); assert.ok(dest && !extra.length);
const cwd=await realpath(candidate),root=resolve(dest);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); clean(); await mkdir(root);
const failures=[];
for(const [suite,[target,fixture,flag]] of Object.entries(nativeCorpusSuites))
{
	const dir=join(root,suite),input=git("show",corpusCandidate+":tests/"+suite+".test.mjs"); await mkdir(dir);
	const first=join(dir,"first"); let baseline;
	for(const pass of ["first","second"])
	{
		const folder=join(dir,pass),scratch=await mkdtemp(join(tmpdir(),"lb-native-build-")); await mkdir(folder);
		try
		{
			const staged=await stageObservedPackageTest(cwd,suite+".test.mjs",scratch,folder);
			assert.deepEqual(await readFile(staged),input);
			const original=join(cwd,"build",fixture,target+".json"); await assert.rejects(access(original),{code: "ENOENT"});
			console.log(suite,pass,"started"); const tap=await open(join(folder,"run.tap"),"wx");
			try
			{
				execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",staged],{
					cwd
					, env: {...process.env,TMPDIR: scratch,["LEAN_BRIDGE_"+target.toUpperCase()+"_"+flag+"_TEST"]: "1"}
					, stdio: ["ignore",tap.fd,tap.fd]
				});
			}
			finally
			{ await tap.close(); }
			await rename(original,join(folder,"report.json"));
			const rows=await checkCFamilyBuild(folder,suite);
			if(pass==="first") baseline=rows;
			else
			{
				assert.deepEqual(rows,baseline,"Independent builds or installed observations disagree: "+suite);
				// Drop only this fresh second build's identical archive after both bytes and execution match.
				for(const row of rows) await unlink(join(folder,row.path,"handoff",row.archive.path));
				assert.deepEqual(await checkCFamilyBuild(folder,suite,first),baseline);
				clean(); const comparison=canonicalJson({
					candidate: corpusCandidate,verifier: process.env.GITHUB_SHA,suite
					, test: sha256(input),rows
				});
				await writeFile(join(dir,"comparison.json"),comparison,{flag: "wx"});
				console.log(suite+" checked: "+sha256(comparison));
			}
		}
		catch(error)
		{
			const tail=await readFile(join(folder,"run.tap"),"utf8").catch(()=>"");
			console.error(suite,pass,error.stack,tail.slice(-6000)); failures.push(suite+"/"+pass+": "+error.message); break;
		}
		finally
		{ await rm(scratch,{recursive: true,force: true}); }
	}
}
clean(); if(failures.length) throw Error(failures.join("\n"));

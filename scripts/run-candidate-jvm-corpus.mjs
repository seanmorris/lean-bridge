/** @file Build and exercise the original candidate JVM tests, retaining both copies of each exact Maven handoff. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,mkdtemp,open,readFile,realpath,rename,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { stageObservedJvmTest } from "./lib/candidate-handoff-observer.mjs";
import { checkJvmCorpusBuild,jvmFixtures } from "./lib/candidate-jvm-corpus.mjs";

const [candidateDir,dest,lane="jvm-corpus",...extra] = process.argv.slice(2);
assert.ok(candidateDir && dest && !extra.length && ["jvm-corpus","jvm-structured"].includes(lane));
const cwd = await realpath(candidateDir), output = resolve(dest);
const git = (...args)=>execFileSync("git",args,{cwd});
const clean = ()=>assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); clean();
await mkdir(output);
const results = {}, failures = [];
for(const [fixture,[flag]] of Object.entries(jvmFixtures))
{
	if(lane==="jvm-structured" && fixture!=="structured-callables") continue;
	for(const pass of ["first","second"])
	{
		const folder = join(output,fixture,pass), tmp = await mkdtemp(join(tmpdir(),"lb-jvm-corpus-"));
		try
		{
			await mkdir(folder,{recursive: true});
			const relative = "jvm-"+fixture+".test.mjs", test = await stageObservedJvmTest(cwd,relative,tmp,folder,lane==="jvm-structured");
			const input = git("show",corpusCandidate+":tests/"+relative);
			assert.deepEqual(await readFile(test),input);
			await writeFile(join(folder,"test.sha256"),sha256(input)+"\n",{flag: "wx"});
			const originalReport = join(cwd,"build",fixture,"jvm.json");
			await assert.rejects(access(originalReport),{code: "ENOENT"});
			const fd = await open(join(folder,"run.tap"),"wx");
			try
			{
				console.log(fixture,pass,"started");
				execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",test],{
					cwd
					, env: {...process.env,TMPDIR: tmp,["LEAN_BRIDGE_JVM_"+flag+"_TEST"]: "1"}
					, stdio: ["ignore",fd.fd,fd.fd]
				});
			}
			finally
			{
				await fd.close();
			}
			await rename(originalReport,join(folder,"report.json"));
			const rows = await checkJvmCorpusBuild(folder,fixture);
			if(pass==="first") results[fixture] = rows;
			else assert.deepEqual(rows,results[fixture],"Relocated builds disagree for "+fixture);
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
await writeFile(join(output,"comparison.json"),canonicalJson({candidate: corpusCandidate,verifier: process.env.GITHUB_SHA,results,failures}),{flag: "wx"});
if(failures.length) throw Error(failures.join("\n"));

/** @file Run the pinned Pulse callers twice per target and replay their installed archives without Lean. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,open,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { canonicalJson } from "../src/capsule/node.mjs";
import { checkNativeDeliveryBuild,compareNativeDelivery,nativeDeliveryTests } from "./lib/candidate-native-delivery.mjs";
import { checkCorpusTap,corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [mode,candidateDir,outputDir,...extra] = process.argv.slice(2);
assert.ok(["collect","inspect"].includes(mode) && candidateDir && outputDir && !extra.length);
const cwd = await realpath(candidateDir), output = resolve(outputDir);
const git = (...args)=>execFileSync("git",args,{cwd});
const clean = ()=>assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
const original = path=>git("show",corpusCandidate+":tests/fixtures/"+path);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); clean();
const collect = mode==="collect";
if(collect) await mkdir(output);
const builds = {}, failures = [];
for(const [host,phases] of Object.entries(nativeDeliveryTests))
{
	builds[host] = {};
	for(const pass of ["first","second"])
	{
		const folder = join(output,host,pass);
		try
		{
			if(collect)
			{
				await mkdir(folder,{recursive: true});
				for(const [phase,title] of Object.entries(phases))
				{
					const tmp = await mkdtemp(join(tmpdir(),"lb-pulse-"));
					try
					{
						const key = "LEAN_BRIDGE_"+host.toUpperCase()+"_TASK_";
						const env = phase==="build" ? {...process.env,[key+"TEST"]: "1",[key+"EVIDENCE_DIR"]: folder}
							: {PATH: "/usr/bin:/bin",HOME: tmp,LC_ALL: "C",[key+"REPLAY_DIR"]: folder};
						env.TMPDIR = tmp;
						if(phase==="replay") execFileSync("/bin/sh",["-ec","! command -v lean && ! command -v lake && command -v cc && command -v cmake"],{env});
						const args = ["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+title.replaceAll("+","\\+")+"$","tests/helpers/"+host+"-task-installed.mjs"];
						const log = join(folder,phase+".tap"), fd = await open(log,"wx");
						console.log(host,pass,phase,"started");
						try
						{
							execFileSync(process.execPath,args,{cwd,env,stdio: ["ignore",fd.fd,fd.fd]});
						}
						catch(error)
						{
							console.error((await readFile(log,"utf8")).slice(-6000)); throw error;
						}
						finally
						{
							await fd.close();
						}
						checkCorpusTap(await readFile(log,"utf8"),title);
					}
					finally
					{
						await rm(tmp,{recursive: true,force: true});
					}
				}
			}
			builds[host][pass] = await checkNativeDeliveryBuild(folder,host,original);
		}
		catch(error)
		{
			failures.push(host+"/"+pass+": "+error.message); break;
		}
	}
}
clean();
const results = failures.length ? null : compareNativeDelivery(builds);
const comparison = canonicalJson({candidate: corpusCandidate,results,failures});
if(collect) await writeFile(join(output,"comparison.json"),comparison,{flag: "wx"});
else assert.equal(await readFile(join(output,"comparison.json"),"utf8"),comparison);
if(failures.length) throw Error(failures.join("\n"));
console.log("Both clean builds and installed replays agree on each native Pulse handoff.");

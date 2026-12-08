/** @file Produce and exercise the pinned direct-proof CPAN distributions on all four Perl ABIs. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,open,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { checkCorpusTap,corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { perlProofConfigs,perlProofModes,runProofPerlInstall } from "./lib/candidate-perl-proof.mjs";
import { stagePerlProofProducer } from "./lib/candidate-perl-proof-stage.mjs";

const [directory,dest,toolchains,...rest]=process.argv.slice(2); assert.ok(toolchains && !rest.length);
const cwd=await realpath(directory), output=resolve(dest), perls=await realpath(toolchains);
const url=f=>pathToFileURL(join(cwd,f)).href, load=f=>import(url(f));
const git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); clean(); await mkdir(output);
const commands=Object.fromEntries(perlProofConfigs.map(c=>[c,join(perls,c,"bin/perl")]));
const {probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs");
for(const c of perlProofConfigs) await probeCheckedRecordPerl(c,commands[c],output);
const test="direct-proof-erasure-language-installed.test.mjs", file="tests/"+test, callerPath="tests/fixtures/direct-proof-erasure-consumers/perl.pl";
const source=git("show",corpusCandidate+":"+file), caller=git("show",corpusCandidate+":"+callerPath);
assert.deepEqual(source,await readFile(join(cwd,file))); assert.deepEqual(caller,await readFile(join(cwd,callerPath)));
const scratch=await mkdtemp(join(tmpdir(),"lb-perl-proof-"));
try
{
	const staged=await stagePerlProofProducer({cwd,scratch,source,commands});
	await writeFile(join(output,"fixture-override.mjs.txt"),staged.wrapper,{flag: "wx"});
	const routes=[];
	for(const route of ["ordinary","reviewed"])
	{
		const dir=join(output,route), records=join(dir,"records"), tap=join(dir,"run.tap"); await mkdir(dir);
		const title="installed direct proof-erasure perl package reproduces and relocates "+route, fd=await open(tap,"wx");
		try
		{
			execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",staged.test],{
				cwd,stdio: ["ignore",fd.fd,fd.fd]
				, env: {...process.env,LEAN_BRIDGE_CORPUS_PERL: commands[perlProofConfigs[0]]
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_TEST: "1"
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_PROFILE: "perl"
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_ROUTES: route
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_OUTPUT: records}
			});
		}
		catch(error)
		{ console.error((await readFile(tap,"utf8")).slice(-6000)); throw error; }
		finally
		{ await fd.close(); }
		checkCorpusTap(await readFile(tap,"utf8"),title);
		const verified=execFileSync(process.execPath,["scripts/check-direct-proof-erasure-language-ci.mjs","--profile","perl","--route",route,"--producer",corpusCandidate,"--directory",records,"--tap",tap],{cwd});
		await writeFile(join(dir,"verified.json"),verified,{flag: "wx"});
		const handoff=join(records,"handoff"), receipt=await readFile(join(handoff,"package-set-receipt.json"));
		const installs=[];
		for(const configuration of perlProofConfigs) for(const mode of perlProofModes)
		{
			console.log(route,configuration,mode);
			installs.push(await runProofPerlInstall({load,configuration,command: commands[configuration],mode,handoff,packages: JSON.parse(receipt).packages,caller,output: join(dir,"installs",configuration,mode)}));
		}
		routes.push({route,receipt: sha256(receipt),verified: JSON.parse(verified),installs});
	}
	clean(); const summary={candidate: corpusCandidate,verifier: process.env.GITHUB_SHA,test: sha256(source),caller: sha256(caller),routes};
	await writeFile(join(output,"comparison.json"),canonicalJson(summary),{flag: "wx"});
}
finally
{ await rm(scratch,{recursive: true,force: true}); }

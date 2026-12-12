/** @file Collect and compare independent builds of the pinned candidate's own installed tests. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,mkdtemp,open,realpath,rename,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { canonicalJson } from "../src/capsule/node.mjs";
import { checkCorpusBuild,corpusCandidate,npmBatches,successorNpmProduct } from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [candidateDir,dest,lane="npm-corpus",mode,field,...extra] = process.argv.slice(2);
assert.ok(candidateDir && dest && !extra.length && (!mode||(["--repair","--successor"].includes(mode)&&["npm-corpus","npm-fields"].includes(lane))));
if(field)assert.ok(["--successor","--repair"].includes(mode)&&lane==="npm-fields"&&Object.hasOwn(npmBatches[lane],field));
if(mode==="--repair"&&lane==="npm-fields")assert.ok(field,"Select the single repaired field suite for this upload");
const product=mode==="--repair"?workshopPackageProduct:mode?successorNpmProduct:corpusCandidate;
assert.ok(Object.hasOwn(npmBatches,lane)); const corpusPackages = npmBatches[lane];
const cwd = await realpath(candidateDir), output = resolve(dest);
const git = (...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),product);
assert.equal(git("status","--porcelain","--untracked-files=no"),"");
assert.equal(process.env.LEAN_BRIDGE_TYPE_CORPUS_BROWSERS,"chromium,firefox,webkit");
await mkdir(output);
const results = {}, failures = [];
for(const fixture of field?[field]:Object.keys(corpusPackages))
{
	const builds = [];
	for(const pass of ["first","second"])
	{
		const folder = join(output,fixture,pass), report = join(cwd,"build",fixture,"npm");
		await mkdir(folder,{recursive: true});
		// Never overwrite or credit a report from a previous run.
		await assert.rejects(access(report),{code: "ENOENT"});
		const fd = await open(join(folder,"run.tap"),"wx");
		const tmp = await mkdtemp(join(tmpdir(),"lb-corpus-"));
		console.log(fixture,pass,"started");
		let failure;
		try
		{
			const args = [
				"--test","--test-concurrency=1","--test-reporter=tap"
				, "--test-name-pattern=^"+corpusPackages[fixture][1]+"$"
				, "tests/component-"+fixture+".test.mjs"
			];
			execFileSync(process.execPath,args,{cwd,stdio: ["ignore",fd.fd,fd.fd],env: {...process.env,TMPDIR: tmp}});
		}
		catch(error)
		{
			failure = error;
		}
		finally
		{
			await fd.close();
			await rm(tmp,{recursive: true,force: true});
		}
		// The candidate test saves the exact packages it installs, even if later checks fail.
		try
		{
			await rename(report,join(folder,"npm"));
			if(failure) throw failure;
			builds.push(await checkCorpusBuild(folder,fixture));
		}
		catch(error)
		{
			failures.push(fixture+"/"+pass+": "+(failure?.message??error.message)); break;
		}
	}
	if(builds.length===2)
	{
		try
		{
			assert.deepEqual(builds[1],builds[0]); results[fixture] = builds[0];
		}
		catch(error)
		{
			failures.push(fixture+": reproducibility: "+error.message);
		}
	}
}
assert.equal(git("status","--porcelain","--untracked-files=no"),"");
assert.equal(git("rev-parse","HEAD"),product);
await writeFile(join(output,"comparison.json"),canonicalJson({candidate: product,verifier: process.env.GITHUB_SHA,results,failures}),{flag: "wx"});
if(failures.length) throw Error(failures.join("\n"));

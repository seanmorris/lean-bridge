/** @file Stage and import all three original package tests before starting an expensive hosted build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {stageObservedPackageTest} from "./lib/candidate-handoff-observer.mjs";
import {scriptedCorpusInputs} from "./lib/successor-scripted-corpus-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [profile,checkout,...rest]=process.argv.slice(2);assert.ok(checkout);const repair=rest[0]==="--repair";
assert.deepEqual(rest,repair?["--repair"]:[]);assert.ok(["ruby","python"].includes(profile));
const cwd=await realpath(checkout),product=repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae",git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"});
assert.equal(git("rev-parse","HEAD").trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const {paths,inputs}=scriptedCorpusInputs(profile,p=>git("show",product+":"+p));
for(const [f,path] of Object.entries(paths))
{
	const scratch=await mkdtemp(join(tmpdir(),"scripted-corpus-inputs-"));
	try
	{
		const folder=join(scratch,"evidence");await mkdir(folder);
		const main=await stageObservedPackageTest(cwd,basename(path),scratch,folder);
		assert.equal(sha256(await readFile(main)),inputs[f].test);
		// Resolve the actual helper graph without compiling packages or promising any coverage.
		execFileSync(process.execPath,["--test","--test-name-pattern=^$",main],{cwd,timeout: 30000});
		console.log(profile+"/"+f+" original test imported: "+inputs[f].test);
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}

/** @file Produce independent nullable and optional-argument npm evidence on the same locked engine. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,mkdtemp,open,readFile,realpath,rename,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate,successorNpmProduct } from "./lib/candidate-npm-corpus.mjs";
import { inspectNpmContract } from "./lib/candidate-npm-contract-build.mjs";
import { npmContractSuites } from "./lib/candidate-npm-contracts.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkSignatureInputs} from "./lib/repaired-npm-signature-inputs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor";if(successor)args.shift();
const candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,dest,suite,...extra]=args;assert.ok(Object.hasOwn(npmContractSuites,suite) && !extra.length);
const cwd=await realpath(checkout),out=resolve(dest),git=(...xs)=>execFileSync("git",xs,{cwd}).toString().trim();
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no"),"");assert.equal(git("rev-parse","HEAD"),candidate);clean();
assert.equal(process.env.LEAN_BRIDGE_TYPE_CORPUS_BROWSERS,"chromium,firefox,webkit");
if(dest==="--preflight")
{
	const cfg=npmContractSuites[suite];
	if(repair)
	{
		const blob=p=>sha256(execFileSync("git",["show","HEAD:"+p],{cwd}));
		const inputs={test: blob("tests/"+cfg.test),caller: blob("tests/fixtures/"+cfg.caller),checker: suite==="optional-parameter"?blob("scripts/check-optional-parameter-npm-ci.mjs"):null};
		console.log(suite+" repaired inputs "+checkSignatureInputs(suite,inputs));
	}
	for(const path of ["tests/"+cfg.test,"tests/fixtures/"+cfg.caller,...suite==="optional-parameter"?["scripts/run-optional-parameter-npm-ci.sh","scripts/check-optional-parameter-npm-ci.mjs"]:[]])
		assert.equal((await readFile(join(cwd,path),"utf8")).trim(),git("show",candidate+":"+path));
	console.log("Verified "+suite+" original installed test and caller at "+candidate);process.exit(0);
}
await mkdir(out,{recursive: true});
if(suite==="host-null")
{
	const report=join(cwd,"build/host-null/npm");
	for(const pass of ["first","second"])
	{
		const d=join(out,pass);await mkdir(d);await assert.rejects(access(report),{code: "ENOENT"});
		const tap=join(d,"run.tap"),fd=await open(tap,"wx"),tmp=await mkdtemp(join(tmpdir(),"lb-host-null-"));
		try
		{
			execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","tests/"+npmContractSuites[suite].test],{cwd,env: {...process.env,TMPDIR: tmp},stdio: ["ignore",fd.fd,fd.fd]});
		}
		catch(e)
		{ console.error((await readFile(tap,"utf8")).slice(-6000));throw e; }
		finally
		{ await fd.close();await rm(tmp,{recursive: true,force: true}); }
		await rename(report,join(d,"npm"));
	}
}
else
{
	const report=join(cwd,"build/optional-parameter-npm-ci");
	await assert.rejects(access(report),{code: "ENOENT"});
	try
	{ execFileSync("bash",["scripts/run-optional-parameter-npm-ci.sh"],{cwd,stdio: "inherit"}); }
	finally
	{
		for(const r of ["ordinary","reviewed"])
			await rename(join(report,r),join(out,r)).catch(e=>{if(e.code!=="ENOENT") throw e;});
	}
}
const result=await inspectNpmContract(out,suite,cwd,candidate);clean();
const fact=canonicalJson({candidate,suite,verifier: process.env.GITHUB_SHA,...result});
await writeFile(join(out,"comparison.json"),fact,{flag: "wx"});console.log(suite+" checked: "+sha256(fact));

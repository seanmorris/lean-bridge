/** @file Check the exact selected JVM tests and their staged imports without starting Lean or Maven. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {stageObservedPackageTest} from "./lib/candidate-handoff-observer.mjs";
import {jvmFieldFixtures,jvmContainerFixtures} from "./lib/candidate-jvm-corpus.mjs";
import {lockedMavenRecord,readMavenLock} from "./lib/candidate-jvm-maven-prerequisites.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";

const [checkout,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length,"Expected clean successor checkout");
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),successorNpmProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {files}=lockedMavenRecord(await readMavenLock());assert.equal(Object.keys(files).length,460);assert.ok(!Object.keys(files).some(p=>p.startsWith("org/leanbridge/")));
for(const [suite,[flag,,,,title]] of Object.entries({...jvmFieldFixtures,...jvmContainerFixtures}))
{
	const name="jvm-"+suite+".test.mjs",tmp=await mkdtemp(join(tmpdir(),"lb-jvm-field-preflight-"));
	try
	{
		const test=await stageObservedPackageTest(cwd,name,tmp,join(tmp,"evidence"),false,"native",suite==="collections");
		assert.deepEqual(await readFile(test),git("show",successorNpmProduct+":tests/"+name));
		const tools=await readFile(join(tmp,"tests/helpers/type-corpus-jvm-tools.mjs"),"utf8");assert.ok(tools.includes("provideLockedMavenDependencies as prepareJvmCorpusDependencies"));
		const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",test],{cwd,encoding: "utf8",env: {...process.env,["LEAN_BRIDGE_JVM_"+flag+"_TEST"]: "0"}});
		assert.ok(tap.includes("ok 1 - "+title+" # SKIP"));assert.match(tap,/# tests 1\n/u);assert.match(tap,/# skipped 1\n/u);assert.doesNotMatch(tap,/^not ok /mu);
		console.log(name+": exact original imports with the locked third-party feed (preflight only)");
	}
	finally
	{await rm(tmp,{recursive: true,force: true});}
}
clean();

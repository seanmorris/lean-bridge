/** @file Check the exact selected JVM tests and their staged imports without starting Lean or Maven. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {stageObservedPackageTest} from "./lib/candidate-handoff-observer.mjs";
import {jvmFixtures,jvmFieldSuites} from "./lib/candidate-jvm-corpus.mjs";
import {lockedMavenRecord,readMavenLock} from "./lib/candidate-jvm-maven-prerequisites.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {structuredExampleSource} from "./lib/candidate-jvm-doc-example.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";

const [checkout,mode,...extra]=process.argv.slice(2);assert.ok(checkout&&(!mode||["--repair-corpus","--repair-fields"].includes(mode))&&!extra.length);
const corpus=mode==="--repair-corpus",product=mode?workshopPackageProduct:successorNpmProduct;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {files}=lockedMavenRecord(await readMavenLock());assert.equal(Object.keys(files).length,460);assert.ok(!Object.keys(files).some(p=>p.startsWith("org/leanbridge/")));
if(corpus)for(const profile of ["java","kotlin"])structuredExampleSource(git("show",product+":docs/consume/"+profile+".md").toString(),profile);
if(mode==="--repair-fields")
{
	// The product compiles its own callers; the sparse verifier must independently reconstruct the same programs.
	const {packetPrograms}=await import("./lib/candidate-jvm-container-fields.mjs");
	const programs={
		aliases: {java: "bb7369ead2a43c780721e1202f37e47673af4df10eb6d31e12378f1b1a744f80",kotlin: "1dc21d859764de77a35674acc4ab9fbcb430e1b4bfdf653341e7623da5894ef4"}
		, variants: {java: "06bc8e668f70de2f5aaeb75b9ee36cdd41831bf16808749b58da069bee35f3c4",kotlin: "94b7a7c18676e6516c9d17fa2615209d6e52ed1d627d16b3d707ff487749d018"}
	};
	for(const [suite,hosts] of Object.entries(programs))for(const [host,digest] of Object.entries(hosts))
		assert.equal(sha256(canonicalJson(packetPrograms(suite,host))),digest,suite+"/"+host+" verifier caller");
}
for(const [suite,[flag,,,,title]] of Object.entries(corpus?jvmFixtures:jvmFieldSuites))
{
	const name="jvm-"+suite+".test.mjs",tmp=await mkdtemp(join(tmpdir(),"lb-jvm-field-preflight-"));
	try
	{
		const test=await stageObservedPackageTest(cwd,name,tmp,join(tmp,"evidence"),suite==="structured-callables","native",corpus?"repaired-corpus":suite==="collections");
		assert.deepEqual(await readFile(test),git("show",product+":tests/"+name));
		const tools=await readFile(join(tmp,"tests/helpers/type-corpus-jvm-tools.mjs"),"utf8");assert.ok(tools.includes("provideLockedMavenDependencies as prepareJvmCorpusDependencies"));
		const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",test],{cwd,encoding: "utf8",env: {...process.env,["LEAN_BRIDGE_JVM_"+flag+"_TEST"]: "0"}});
		assert.ok(tap.includes("ok 1 - "+title+" # SKIP"));assert.match(tap,/# tests 1\n/u);assert.match(tap,/# skipped 1\n/u);assert.doesNotMatch(tap,/^not ok /mu);
		console.log(name+": exact original imports with the locked third-party feed (preflight only)");
	}
	finally
	{await rm(tmp,{recursive: true,force: true});}
}
clean();

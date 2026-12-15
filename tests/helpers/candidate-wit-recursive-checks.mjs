/** @file Verify the substantive Wasmtime test selection and identify the exact C consumers without compiling Lean locally. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import test from "node:test";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {witRecursivePrograms,witRecursiveTitle,witRecursiveTyped} from "../../scripts/lib/candidate-wit-recursive-build.mjs";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";
import {witRecursiveCallableDocumentation} from "./wit-recursive-callable-docs.mjs";
test("native Wasmtime evidence uses the generated public callback types and verbatim documented C program",async()=>{
	const ir=nativeRecursiveCallableReviewedIr(),src=await readFile(witRecursiveTyped,"utf8"),docs=await witRecursiveCallableDocumentation(),out=witRecursivePrograms(ir,src,docs);
	assert.deepEqual(out.contract.recursive,["parameter","result","callback-parameter","callback-result"]);
	assert.equal(new Set(Object.values(out.programs)).size,4);assert.throws(()=>witRecursivePrograms(ir,src.replace("/* GENERATED_BINDINGS */",""),docs));
});
test("stage the unchanged Wasmtime package test and select only the installed recursive case",async()=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-wit-recursive-preflight-"));try
{
		const root=resolve("."),name="wit-recursive-callable-package.test.mjs",helper="tests/helpers/wit-recursive-callable-packages.mjs";
		const staged=await stageObservedPackageTest(root,name,join(dir,"stage"),join(dir,"unused"));
		assert.deepEqual(await readFile(staged),await readFile(join(root,"tests",name)));
		assert.deepEqual(await readFile(join(dir,"stage",helper)),await readFile(join(root,helper)));
		const env={...process.env,LEAN_BRIDGE_WIT_RECURSIVE_CALLABLE_INSTALLED_TEST: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+witRecursiveTitle+"$",staged],{cwd: root,encoding: "utf8",env});
		assert.ok(tap.includes("ok 1 - "+witRecursiveTitle+" # SKIP"));assert.match(tap,/^# tests 1$/mu);assert.match(tap,/^# skipped 1$/mu);
}finally
{await rm(dir,{recursive: true});}
});

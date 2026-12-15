/** @file Confirm both native callers are the intended programs and the combined test stages with all imports intact. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {nativeRecursiveSuite,nativeRecursiveTitle,recursiveCFamilySources} from "../../scripts/lib/candidate-native-recursive-build.mjs";
import {portableRecursiveContract} from "../../scripts/lib/candidate-portable-recursive.mjs";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";
test("both native programs exercise recursive calls and distinct nested alias controls",async()=>{
	const programs=await recursiveCFamilySources();
	assert.deepEqual(Object.fromEntries(Object.entries(programs).map(([k,v])=>[k,sha256(v)])),{
		c: "6326378d4806070281cbd1f2dd412b35ca78ae2d2eef7882fcc5d0fd86ed0f99"
		, cpp: "79a8f19100733d6b46e5aa668144bcfe386625f2f79b22c2c01291048a7070bb"});
	for(const source of Object.values(programs))for(const t of ["call_recursive","call_nested_plain","call_nested_alias"])assert.ok(source.includes(t),t);
	const contract=portableRecursiveContract(nativeRecursiveCallableReviewedIr());
	assert.equal(contract.recursive.length,4);assert.notEqual(contract.aliases.Alias,contract.aliases.Plain);
});
test("the observer stages the exact candidate test and selects only the installed paired consumer",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-native-recursive-preflight-"));
	try
{
		const root=resolve("."),file=nativeRecursiveSuite+".test.mjs",records=join(scratch,"records");await mkdir(records);
		const staged=await stageObservedPackageTest(root,file,join(scratch,"stage"),records);
		assert.deepEqual(await readFile(staged),await readFile(join(root,"tests",file)));
		// With the heavy opt-in disabled, a single named skip proves selection/imports, never an installed pass.
		const env={...process.env,LEAN_BRIDGE_CPP_RECURSIVE_CALLABLE_TEST: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+nativeRecursiveTitle.replaceAll("+","\\+")+"$",staged],
			{cwd: root,encoding: "utf8",env});assert.ok(tap.includes("ok 1 - "+nativeRecursiveTitle+" # SKIP"),tap);
		assert.match(tap,/^# tests 1$/mu);assert.match(tap,/^# skipped 1$/mu);
}finally
{await rm(scratch,{recursive: true});}
});

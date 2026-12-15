/** @file Validate the selected CPAN fixture, ABI boundaries and the two separate alias callers before a hosted build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import test from "node:test";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";
import {perlRecursiveCallableDocumentation} from "./perl-recursive-callable-docs.mjs";
import {checkPerlRecursiveOutcome,perlRecursiveSites,perlRecursiveTitle} from "../../scripts/lib/candidate-perl-recursive-build.mjs";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
test("the CPAN source uses both the alias and its plain control and checks an independent recursive result",async()=>{
	const p="tests/fixtures/structured-callable-consumers/perl-recursive.pl",s=await readFile(p,"utf8"),ir=nativeRecursiveCallableReviewedIr(),sites=perlRecursiveSites(ir,s);
	assert.deepEqual(sites.contract.recursive,["parameter","result","callback-parameter","callback-result"]);
	assert.throws(()=>perlRecursiveSites(ir,s.replace("call_nested_plain($payload, $plain)","call_nested_alias($payload, $nested)")));
	assert.throws(()=>checkPerlRecursiveOutcome({perl: "v5.36.3",threaded: false},"5.36.3-threaded"));
	const d=await perlRecursiveCallableDocumentation();assert.ok(d.consumer.includes("LeanBridge::Recursive::call_recursive"));
});
test("the Perl acceptance and public test stay unchanged when install receipts are retained",async()=>{
	const root=resolve("."),file="perl-recursive-callables.test.mjs",helper="tests/helpers/perl-recursive-callable-acceptance.mjs",dir=await mkdtemp(join(tmpdir(),"lb-recursive-cpan-preflight-"));
	try
{
		const path=await stageObservedPackageTest(root,file,join(dir,"stage"),join(dir,"unused"));
		assert.deepEqual(await readFile(path),await readFile(join(root,"tests",file)));
		assert.deepEqual(await readFile(join(dir,"stage",helper)),await readFile(join(root,helper)));
		const env={...process.env,LEAN_BRIDGE_PERL_RECURSIVE_CALLABLE_TEST: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+perlRecursiveTitle+"$",path],{cwd: root,env,encoding: "utf8"});
		assert.ok(tap.includes("ok 1 - "+perlRecursiveTitle+" # SKIP"));assert.match(tap,/^# skipped 1$/mu);
}finally
{await rm(dir,{recursive: true});}
});

/** @file Preflight capture of both independent author calls without attributing installed coverage. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {recursivePortableReview} from "../../scripts/lib/candidate-portable-recursive.mjs";
import {checkRecursiveZendBuilds,observedZendRecursiveFixture,zendRecursiveControl} from "../../scripts/lib/repaired-zend-recursive-builds.mjs";
import {stageZendRecursiveTest} from "../../scripts/lib/candidate-zend-recursive-stage.mjs";
test("the recursive Zend observer wraps precisely the frozen compiler call and retains the existing callers",async()=>{
	const raw=await readFile(new URL("./php-wasm-recursive-callable-packages.mjs",import.meta.url)),s=observedZendRecursiveFixture(raw);
	assert.ok(s.includes("observeRecursiveZendBuild(buildCanonicalProject,"));assert.ok(s.includes("await checkPhpWasmRecursiveHosts("));
	assert.ok(s.includes("await rm(author,"));assert.throws(()=>observedZendRecursiveFixture(Buffer.concat([raw,Buffer.from(" ")])));
});
test("the instrumented suite loads against the actual product checkout without starting an SDK build",async()=>{
	const cwd=resolve("."),scratch=await mkdtemp(join(tmpdir(),"repaired-zend-recursive-preflight-"));
	try
{
		const suite=await stageZendRecursiveTest(cwd,scratch,join(scratch,"unused"),true);
		const env={...process.env,LEAN_BRIDGE_PHP_WASM_RECURSIVE_PACKAGE_TEST: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^recursive and nested-alias PHP-Wasm callables execute from offline-installed npm and Composer archives$",suite],{cwd,env,encoding: "utf8"});
		assert.match(tap,/^# tests 1$/mu);assert.match(tap,/^# skipped 1$/mu);
}finally
{await rm(scratch,{recursive: true});}
});
test("reused authors, wrong archive sets and borrowed reviews cannot represent four independent recursive builds",async()=>{
	const {rows}=await zendRecursiveControl(),captures=["first","second"].map(pass=>({pass
	, builds: rows.map((r,i)=>({
		route: r.path
		, cache: {policy: "off",directory: null}
		, author: sha256(pass+r.path+"src")
		, output: sha256(pass+r.path+"out")
		, review: i?recursivePortableReview:null
		, tree: r.tree
		, binding: r.binding
		, runtime: r.runtime
		, receipt: r.receipt
		, config: sha256(r.path)
		, packs: Object.fromEntries(Object.entries(r.packages).map(([k,{name,version,archive}])=>[k,{name,version,archive}]))
	}))}));
	checkRecursiveZendBuilds(captures,rows);
	for(const change of [
		v=>{v.pop();}
		, v=>{v[1].builds[1].author=v[0].builds[1].author;}
		, v=>{v[0].builds[1].review=null;}

		, v=>{v[0].builds[0].packs.component=v[0].builds[1].packs.component;}
		, v=>{v[1].builds[0].cache.policy="use";}]){
		const copy=structuredClone(captures);change(copy);assert.throws(()=>checkRecursiveZendBuilds(copy,rows));
		}
});

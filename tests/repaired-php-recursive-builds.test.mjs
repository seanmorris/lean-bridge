/** @file Check independent recursive-value builds for PHP. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,readFile,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {candidateProbeTestRoot,originalProbe} from "./helpers/candidate-probe-test-root.mjs";
import {beforeInstalledReleaseSource} from "./helpers/installed-release-source-history.mjs";
import {phpProbeHeaderWitness,phpRecursiveNativeProbe} from "../scripts/lib/candidate-php-recursive-header.mjs";
import {nativeRecursiveCallableExports as exportsList,nativeRecursiveCallableArities as arities} from "./helpers/native-recursive-callable-fixture.mjs";
import {recursivePortableReview} from "../scripts/lib/candidate-portable-recursive.mjs";
import {stageObservedPackageTest} from "../scripts/lib/candidate-handoff-observer.mjs";
import {recursiveComposerTitle} from "../scripts/lib/candidate-recursive-composer.mjs";
import {checkRecursiveComposerCaptures,originalPhpRecursive,stagePhpRecursiveCompiler} from "../scripts/lib/repaired-php-recursive-builds.mjs";
test("observe the repaired PHP compiler without replacing either public consumer",async t=>{
	const cwd=resolve("."),control=await originalPhpRecursive();
	for(const [p,h] of Object.entries(control.inputs))
	{
		const bytes=p==="tests/helpers/"+phpRecursiveNativeProbe
			?await originalProbe(phpRecursiveNativeProbe,phpProbeHeaderWitness.original)
			:await readFile(join(cwd,p));
		const guide=p==="docs/php.md"||p==="docs/publish/php.md";
		assert.equal(sha256(guide?beforeInstalledReleaseSource(p,bytes,h):bytes),h,p);
	}
	const dir=await mkdtemp(join(tmpdir(),"lb-php-recursive-preflight-"));t.after(()=>rm(dir,{recursive: true}));
	const folder=join(dir,"captures"),scratch=join(dir,"stage");await mkdir(folder);
	const file=control.suite+".test.mjs";
	const root=await candidateProbeTestRoot(dir,file,[
		"php-recursive-callable-acceptance.mjs"
		, "php-recursive-callable-probes.mjs",phpRecursiveNativeProbe
	],phpProbeHeaderWitness.original);
	const entry=await stageObservedPackageTest(root,file,scratch,folder);await stagePhpRecursiveCompiler(scratch);
	assert.equal(sha256(await readFile(entry)),control.test);await assert.rejects(stagePhpRecursiveCompiler(scratch));
	const env={...process.env,LEAN_BRIDGE_PHP_RECURSIVE_CALLABLE_TEST: "0"};delete env.NODE_TEST_CONTEXT;
	const tap=execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1","--test-name-pattern=^"+recursiveComposerTitle+"$",entry],{cwd,env,encoding: "utf8"});
	assert.ok(tap.includes("ok 1 - "+recursiveComposerTitle+" # SKIP"));assert.match(tap,/^# tests 1$/mu);
});
test("the PHP capture needs four distinct author/build pairs, both source routes and exact package bytes",async()=>{
	const {rows}=await originalPhpRecursive(),trials=["first","second"].map(pass=>({pass
	, builds: rows.map((r,i)=>({
		route: r.path
		, author: sha256(pass+r.path)
		, output: sha256("output"+pass+r.path)
		, cache: {policy: "off",directory: null}
		, review: i?recursivePortableReview:null
		, config: sha256(canonicalJson({schemaVersion: 1,modules: ["Structured"],targets: {"php-native": {name: "lean-bridge/structured",version: "1.0.0"}},...i?{}:{exports: exportsList,arities}}))
		, tree: r.tree
		, binding: r.binding
		, runtime: r.runtime
		, model: r.model
		, receipt: r.receipt
		, archive: r.archive.sha256
	}))}));checkRecursiveComposerCaptures(trials,rows);
	for(const change of [
		t=>t[1].builds[1].cache.policy="read"
		, t=>t.reverse()
		, t=>t[1].builds.reverse()
		, t=>t[1].builds[0].author=t[0].builds[1].output

		, t=>t[0].builds[1].review=null
		, t=>t[0].builds[0].archive=rows[1].archive.sha256]){
		const bad=structuredClone(trials);change(bad);assert.throws(()=>checkRecursiveComposerCaptures(bad,rows));
		}
});

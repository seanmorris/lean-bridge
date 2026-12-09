/** @file Check the exact native PHP test selection and distinguish the alias control from the tree recursion. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import test from "node:test";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {composerProgram,recursiveComposerSites,recursiveComposerTitle} from "../../scripts/lib/candidate-recursive-composer.mjs";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";
import {phpRecursiveCallableDocumentation} from "./php-recursive-callable-docs.mjs";
test("the original recursive PHP caller and documentation cover nested aliases and recursive values",async()=>{
	const source=await readFile(composerProgram,"utf8"),ir=nativeRecursiveCallableReviewedIr(),sites=recursiveComposerSites(ir,source);
	assert.equal(sites.raw,"30dd194d0eac27a4fd103cd0a53046b3d401acfd8fd94948a14772299897760e");assert.notEqual(sites.modes.weak,sites.modes.strict);
	for(const t of ["foreach(['alias','plain'] as $alias)","fn()=>$recursive($tree,80)"])assert.throws(()=>recursiveComposerSites(ir,source.replace(t,"")));
	const d=await phpRecursiveCallableDocumentation();assert.equal(d.example.stdout,"42\n20\n42\n");assert.ok(d.example.source.includes("call_recursive"));assert.ok(d.source.includes("def callNestedAlias"));
});
test("stage the unmodified original acceptance and select recursive without running the mixed or historical tests",async()=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-composer-recursive-preflight-"));try{
		const root=resolve("."),file="php-recursive-callables.test.mjs",folder=join(dir,"unused");await mkdir(folder);
		const staged=await stageObservedPackageTest(root,file,join(dir,"stage"),folder);assert.deepEqual(await readFile(staged),await readFile(join(root,"tests",file)));
		const h="tests/helpers/php-recursive-callable-acceptance.mjs";assert.deepEqual(await readFile(join(dir,"stage",h)),await readFile(join(root,h)));
		const env={...process.env,LEAN_BRIDGE_PHP_RECURSIVE_CALLABLE_TEST:"0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+recursiveComposerTitle+"$",staged],{cwd:root,encoding:"utf8",env});
		assert.ok(tap.includes("ok 1 - "+recursiveComposerTitle+" # SKIP"));assert.match(tap,/^# tests 1$/mu);assert.match(tap,/^# skipped 1$/mu);
	}finally{await rm(dir,{recursive:true});}
});

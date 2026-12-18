/** @file Check the exact native PHP test selection and distinguish the alias control from the tree recursion. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {candidateProbeTestRoot,originalProbe} from "./candidate-probe-test-root.mjs";
import test from "node:test";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {phpProbeHeaderWitness,phpRecursiveNativeProbe,stagePhpRecursiveProbe} from "../../scripts/lib/candidate-php-recursive-header.mjs";
import {brokerHeader,linuxBrokerHeader} from "../../src/backends/native/runtime-broker.mjs";
import {nativeCallbackHeader,nativeSharedRuntimeHeader} from "../../src/build/native-component.mjs";
import {sha256} from "../../src/capsule/node.mjs";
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
	const dir=await mkdtemp(join(tmpdir(),"lb-composer-recursive-preflight-"));try
{
		const file="php-recursive-callables.test.mjs",folder=join(dir,"unused");await mkdir(folder);
		const root=await candidateProbeTestRoot(dir,file,["php-recursive-callable-acceptance.mjs","php-recursive-callable-probes.mjs",phpRecursiveNativeProbe],phpProbeHeaderWitness.original);
		const staged=await stageObservedPackageTest(root,file,join(dir,"stage"),folder);assert.deepEqual(await readFile(staged),await readFile(join(root,"tests",file)));
		for(const h of ["php-recursive-callable-acceptance.mjs","php-recursive-callable-probes.mjs",phpRecursiveNativeProbe])
{
			const p=join("tests/helpers",h),copy=join(dir,"stage",p),source=await readFile(join(root,p));
			assert.ok((await lstat(copy)).isFile());assert.deepEqual(await readFile(copy),h===phpRecursiveNativeProbe?stagePhpRecursiveProbe(source):source);
}
		const env={...process.env,LEAN_BRIDGE_PHP_RECURSIVE_CALLABLE_TEST: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+recursiveComposerTitle+"$",staged],{cwd: root,encoding: "utf8",env});
		assert.ok(tap.includes("ok 1 - "+recursiveComposerTitle+" # SKIP"));assert.match(tap,/^# tests 1$/mu);assert.match(tap,/^# skipped 1$/mu);
}finally
{await rm(dir,{recursive: true});}
});
test("only the Linux header reproduces the original Composer runtime manifest; never patch an unknown probe",async()=>{
	const bytes=await originalProbe(phpRecursiveNativeProbe,phpProbeHeaderWitness.original),staged=stagePhpRecursiveProbe(bytes);
	const original=bytes.toString().split("\n"),copy=staged.toString().split("\n");
	assert.equal(original.length,copy.length);assert.deepEqual(copy.filter((line,i)=>line!==original[i]),["import { linuxBrokerHeader as brokerHeader } from '../../src/backends/native/runtime-broker.mjs';"]);
	assert.throws(()=>stagePhpRecursiveProbe(Buffer.concat([bytes,Buffer.from("\n")])));
	assert.throws(()=>stagePhpRecursiveProbe(staged));
	const compose=s=>s.replace("#ifdef __cplusplus\n}",nativeCallbackHeader+"\n#ifdef __cplusplus\n}");
	const id=s=>({bytes: Buffer.byteLength(s),sha256: sha256(s)});
	assert.deepEqual(id(compose(brokerHeader)),phpProbeHeaderWitness.portable);
	assert.equal(compose(linuxBrokerHeader),nativeSharedRuntimeHeader);
	assert.deepEqual(id(nativeSharedRuntimeHeader),phpProbeHeaderWitness.linux);
});

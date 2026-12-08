/** @file Check observation-only staging and reject incomplete or substituted JVM evidence. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { jvmCallerEvidence,jvmFixtures } from "../../scripts/lib/candidate-jvm-corpus.mjs";
import { observeJvmHandoff,stageObservedJvmTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { createPackageSetHandoff,retainPackageSetEvidence } from "./package-set.mjs";

test("the observer retains a closed receipt set without modifying or wiring the consumer",async t=>{
	const {root: handoff,receiptPath} = await createPackageSetHandoff(t);
	const scratch = await mkdtemp(join(tmpdir(),"lb-handoff-"));
	t.after(()=>rm(scratch,{recursive: true,force: true}));
	const source = join(scratch,"release"), project = join(scratch,"project"), folder = join(scratch,"evidence");
	await mkdir(join(source,"native/component"),{recursive: true}); await mkdir(project); await mkdir(folder);
	await writeFile(join(source,"native/component/model.json"),'{"sourceIdentity":{}}');
	await writeFile(join(project,"lean-bridge.exports.json"),'{"exports":["test"]}');
	const bytes = await readFile(receiptPath);
	await observeJvmHandoff(source,handoff,folder,retainPackageSetEvidence);
	assert.deepEqual(await readFile(join(folder,"ordinary-source/handoff/package-set-receipt.json")),bytes);
	assert.deepEqual(await readFile(receiptPath),bytes);
	await assert.rejects(observeJvmHandoff(source,handoff,folder,retainPackageSetEvidence),{code: "EEXIST"});
	await writeFile(join(project,"unexpected.binding-ir.json"),"{}");
	await assert.rejects(observeJvmHandoff(source,handoff,folder,retainPackageSetEvidence),{code: "ERR_ASSERTION"});
});

test("only the handoff test helper changes; all three original JVM suites still load byte-for-byte",async t=>{
	for(const [fixture,[flag,,,,name]] of Object.entries(jvmFixtures))
	{
		const scratch = await mkdtemp(join(tmpdir(),"lb-jvm-observer-test-"));
		t.after(()=>rm(scratch,{recursive: true,force: true}));
		const file = "jvm-"+fixture+".test.mjs", source = resolve("tests",file);
		const path = await stageObservedJvmTest(resolve("."),file,scratch,join(scratch,"evidence"));
		assert.deepEqual(await readFile(path),await readFile(source));
		assert.equal(await realpath(join(scratch,"src")),await realpath(resolve("src")));
		const env = {...process.env,["LEAN_BRIDGE_JVM_"+flag+"_TEST"]: ""};
		delete env.NODE_TEST_CONTEXT;
		const tap = execFileSync(process.execPath,["--test","--test-reporter=tap",path],{encoding: "utf8",env});
		assert.ok(tap.includes(name+" # SKIP")); assert.match(tap,/# pass 0\n/u);
	}
});

test("installed JVM evidence matches the JAR and POM, public execution and negative calls, not just a green test",async()=>{
	const bytes = await readFile("docs/evidence/jvm-structured-callables-20260925.json");
	const {reports} = JSON.parse(bytes);
	for(const row of reports) jvmCallerEvidence(row,row.packages[0],"structured-callables");
	for(const edit of [
		r=>{r.jvm.archiveSha256 = "0".repeat(64);}
		, r=>{r.jvm.pomSha256 = "0".repeat(64);}
		, r=>{r.jvm.runtimeOnlyExecution = false;}
		, r=>{r.jvm.deployment["package.jar"].sha256 = "0".repeat(64);}
		, r=>{r.observation.results.pop();}
		, r=>{r.jvm.runtimeModules = ["java.compiler@22.0.2"];}
		, r=>{r.jvm.handoffRemovedBeforeExecution = false;}
	]) {
		const row = structuredClone(reports.find(r=>r.profile==="kotlin")); edit(row);
		assert.throws(()=>jvmCallerEvidence(row,row.packages[0],"structured-callables"));
	}
});

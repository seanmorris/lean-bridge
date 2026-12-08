/** @file Check observation-only staging and reject incomplete or substituted JVM evidence. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { jvmCallerEvidence,jvmFieldFixtures,jvmFixtures } from "../../scripts/lib/candidate-jvm-corpus.mjs";
import { observeJvmHandoff,stageObservedJvmTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { createPackageSetHandoff,retainPackageSetEvidence } from "./package-set.mjs";
import { structuredExampleSource } from "../../scripts/lib/candidate-jvm-doc-example.mjs";
import { addPartialJvmCells,addStructuredJvmCells } from "../../scripts/lib/candidate-jvm-positions.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import { jvmCollectionConsumer,jvmCollectionDocumentation,jvmCollectionPublicChecks } from "./jvm-collection-fixture.mjs";

test("collections require the exact candidate caller, documentation, fault controls and relocated execution",async()=>{
	// Historical controls exercise the validator only; neither is a candidate receipt.
	const src=new URL("../../docs/evidence/kotlin-collections-20260922.json",import.meta.url);
	const {executions}=JSON.parse(await readFile(src)), testRow=r=>jvmCallerEvidence(r,r.packages[0],"collections");
	for(const h of ["java","kotlin"])
	{
		const r=structuredClone(executions.find(row=>row.profile===h));
		assert.equal(r.documentation.sourceSha256,sha256(jvmCollectionDocumentation(h).source));
		assert.equal(r.jvm.signaturesSha256,sha256(jvmCollectionPublicChecks(h)));
		const expected=sha256(jvmCollectionConsumer(h));
		if(h==="java")
		{
			assert.notEqual(r.jvm.consumerSourceSha256,expected);assert.throws(()=>testRow(r));
		}
		r.jvm.consumerSourceSha256=expected;assert.equal(testRow(r).profile,h);
		for(const edit of [v=>{v.jvm.handoffRemovedBeforeExecution=false;},v=>{v.faults.malformed.nativeCalls=1;},v=>{v.documentation.stdout="42";},v=>{v.calls=0;},v=>{v.faults.checkpoints=0;},v=>{v.jvm.consumerSourceSha256="0".repeat(64);}])
		{const damaged=structuredClone(r);edit(damaged);assert.throws(()=>testRow(damaged));}
	}
});

test("structured JVM evidence adds 96 unique cells, preserving overlap and the compiled alias boundary",async()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url), raw=new Map();
	for(const key of ["ledger","jvm-partial-corpus","jvm-partial-positions","jvm-structured-corpus","jvm-structured-positions"])
		raw.set(key,await readFile(new URL(key+".json",dir)));
	const read=key=>raw.get(key), ledger=JSON.parse(read("ledger")), exact=new Map();
	addPartialJvmCells(exact,ledger,read); addStructuredJvmCells(exact,ledger,read);
	assert.equal(exact.size,432); assert.equal(exact.get("java/tuple/reviewed-ir/parameter").evidence,"jvm-partial-compounds");
	assert.ok(exact.has("kotlin/option/reviewed-ir/callback-result")); assert.ok(!exact.has("java/alias/reviewed-ir/callback-result"));
	assert.ok(!exact.has("java/recursive/ordinary-source/parameter")); assert.throws(()=>addStructuredJvmCells(new Map(),ledger,read));
	const pos=JSON.parse(read("jvm-structured-positions")); pos.results["structured-callables"].facts.at(-1).positions.push("callback-result");
	const bytes=Buffer.from(JSON.stringify(pos)), key="jvm-structured-positions";
	assert.throws(()=>addStructuredJvmCells(new Map(),{...ledger,jvmStructured: {...ledger.jvmStructured,[key]: sha256(bytes)}},k=>k===key ? bytes : read(k)));
});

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

test("only the handoff test helper changes; all original JVM suites load byte-for-byte",async t=>{
	for(const [fixture,[flag,,,,name]] of Object.entries({...jvmFixtures,...jvmFieldFixtures}))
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

test("the structured retry selects the complete named source, not a nearby tariff fragment",async t=>{
	const scratch = await mkdtemp(join(tmpdir(),"lb-jvm-named-test-"));
	t.after(()=>rm(scratch,{recursive: true,force: true}));
	await stageObservedJvmTest(resolve("."),"jvm-structured-callables.test.mjs",scratch,join(scratch,"evidence"),true);
	const staged = await import(pathToFileURL(join(scratch,"tests/helpers/jvm-structured-callable-fixture.mjs")));
	for(const profile of ["java","kotlin"])
	{
		const guide = execFileSync("git",["show",corpusCandidate+":docs/consume/"+profile+".md"],{encoding: "utf8"});
		const source = structuredExampleSource(guide,profile), [example] = staged.jvmStructuredCallableExamples(profile);
		assert.equal(source,example.source); assert.equal(example.stdout,"copied\nfalse\n2\n");
		assert.equal(sha256(source),profile==="java" ? "1ad3c7115a63280956b967d7e099ae83edbe061e38cdb0643cb99ad5fcddbfe9" : "f6ce48b5241cb269b7a8f2e86867b39610d308239b389699ede25b356f4dc410");
		const label = "`"+example.file+"`:";
		for(const wrong of [guide.replace(label,"missing"),guide.replace(label,label+"\n"+label),guide.replace(label,"### Other section\n"+label)])
			assert.throws(()=>structuredExampleSource(wrong,profile));
	}
	await assert.rejects(stageObservedJvmTest(resolve("."),"jvm-compounds.test.mjs",join(scratch,"wrong"),join(scratch,"wrong-out"),true));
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

test("partial Maven acceptance excludes structured callbacks and the unread Unit callback argument",async()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url), raw=new Map();
	for(const k of ["ledger","jvm-partial-corpus","jvm-partial-positions"]) raw.set(k,await readFile(new URL(k+".json",dir)));
	const read=k=>raw.get(k), ledger=JSON.parse(read("ledger")), exact=new Map();
	addPartialJvmCells(exact,ledger,read); assert.equal(exact.size,336);
	assert.ok(exact.has("java/char/reviewed-ir/callback-parameter")); assert.ok(exact.has("kotlin/tuple/ordinary-source/field"));
	assert.ok(!exact.has("java/unit/ordinary-source/callback-parameter")); assert.ok(!exact.has("kotlin/option/reviewed-ir/callback-result"));
	for(const edit of [p=>p.results.compounds.routes.pop(),p=>p.results.callables.facts[0].positions.push("callback-parameter"),p=>{p.results.compounds.routes[0].callers.reverse();}])
	{
		const key="jvm-partial-positions", pos=JSON.parse(read(key)); edit(pos); const bytes=Buffer.from(JSON.stringify(pos));
		assert.throws(()=>addPartialJvmCells(new Map(),{...ledger,jvmPartial: {...ledger.jvmPartial,[key]: sha256(bytes)}},k=>k===key ? bytes : read(k)));
	}
});

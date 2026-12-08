/** @file Historical reports and deliberately damaged callers test the verifier, never the release candidate. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { componentRecordFields,componentRecordSuites } from "../../scripts/lib/candidate-component-record-fields.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { phpCorpusFacts } from "../../scripts/lib/candidate-php-corpus.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import * as php from "./php-collection-fixture.mjs";
import { witCollectionConsumer } from "./wit-collection-fixture.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p],{maxBuffer: 8<<20});
for(const suite of Object.keys(componentRecordSuites)) test(suite+" requires its own unmodified test and positive and negative field comparisons",async t=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-component-fields-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
	const file=suite+".test.mjs",staged=await stageObservedPackageTest(resolve("."),file,scratch,scratch);
	assert.deepEqual(await readFile(staged),original("tests/"+file));
	const ir=collectionReviewedIr(),isPhp=suite==="php-collections",caller=isPhp ? php.phpCollectionConsumer("strict","reviewed-ir") : await witCollectionConsumer();
	assert.equal(componentRecordFields(suite,ir,caller).length,21);
	for(const term of isPhp ? ["!callPublic('record_inspect'","same(callPublic('record_shuffle'"] : ["!inspected.of.boolean","expect(\"record-shuffle\""])
		assert.throws(()=>componentRecordFields(suite,ir,caller.replaceAll(term,"skipped")));
	assert.throws(()=>componentRecordFields(suite,{...ir,declarations: []},caller));
});
test("native Composer record checks require both installed lexical modes, the repeated public caller and unchanged binaries",()=>{
	const prior=JSON.parse(original("docs/evidence/php-native-collections-20260922.json"));
	const check=row=>phpCorpusFacts("php-collections",row,row.php.packageReceipt,"",php);
	for(const row of prior.executions)
	{
		const v=check(row);assert.notEqual(v.sources.strict,v.sources.weak);
		for(const edit of [r=>r.php.executions.pop(),r=>{r.faults.publicConsumersRepeatedAfterProbe=false;},r=>{r.php.executions[1].observation.native_libraries={};},r=>{r.documentation.stdout="";}])
		{const bad=structuredClone(row);edit(bad);assert.throws(()=>check(bad));}
	}
});

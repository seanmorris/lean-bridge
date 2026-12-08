/** @file Controls for native PHP evidence; these historical inputs grant no release credit. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { phpCorpusFacts,phpSuites } from "../../scripts/lib/candidate-php-corpus.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url));
const evidence=k=>JSON.parse(readFileSync(join(root,"docs/evidence",k+".json")));
const legacy=evidence("php-structured-callables-20260925"),source=readFileSync(join(root,"tests/fixtures/structured-callable-consumers/php.php"),"utf8");
const inspect=(suite,row)=>phpCorpusFacts(suite,row,(row.installation??row).php.packageReceipt,source);

test("source staging preserves each original test byte-for-byte, including its fault and documentation paths",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-php-stage-"));
	try
	{
		for(const suite of Object.keys(phpSuites))
		{
			const filename=suite+".test.mjs",copy=await stageObservedPackageTest(root,filename,join(scratch,suite),scratch);
			assert.deepEqual(await readFile(copy),await readFile(join(root,"tests",filename)));
		}
		await assert.rejects(stageObservedPackageTest(root,"php-wasm-callables.test.mjs",scratch,scratch));
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});

test("historical lexical-mode controls bind the deployed archive, native libraries and both exact callers",()=>{
	for(const [suite,rows] of [["php-callables",legacy.primitiveRegression.report.reports],["php-structured-callables",legacy.report.reports]])
		for(const row of rows)
		{
			const facts=inspect(suite,row);
			assert.ok(facts.counts.weak>50000 && facts.counts.strict>50000); assert.notEqual(facts.sources.weak,facts.sources.strict);
		}
	const compounds=evidence("php-native-compounds-20260920").executions;
	for(const row of compounds)
	{
		assert.equal(row.php.packageReceipt.glibcMinimumVersion,"2.36");
		assert.throws(()=>inspect("php-compounds",row),/2\.38/u);
	}
});

test("missing modes, replaced public callers, mismatched loaded libraries and instrumented-only evidence are refused",()=>{
	const record=legacy.report.reports[0];
	for(const change of [
		r=>{r.installation.php.executions.pop();}
		, r=>{r.installation.php.consumerSources.strict=r.installation.php.consumerSources.weak;}
		, r=>{r.installation.php.deployment["weak.php"].sha256="0".repeat(64);}
		, r=>{r.installation.php.executions[1].observation.libraries={};}
		, r=>{r.sourceRemovedBeforeInstallation=false;}
		, r=>{r.publicCallsUninstrumented=false;}
		, r=>{r.faults.publicConsumersRepeatedAfterProbe=false;}
		, r=>{r.path="reviewed-ir";}
	]){
		const edited=structuredClone(record); change(edited); assert.throws(()=>inspect("php-structured-callables",edited));
	}
});

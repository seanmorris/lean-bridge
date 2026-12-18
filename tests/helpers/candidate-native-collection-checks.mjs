/** @file Exercise the field witnesses and runtime validator on original historical C and C++ callers. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { nativeCollectionFields,nativeCollectionExecution } from "../../scripts/lib/candidate-native-collection.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import { nativeCollectionConsumer } from "./native-collection-consumers.mjs";

const historical=JSON.parse(execFileSync("git",["show",corpusCandidate+":docs/evidence/native-collections-20260921.json"],{maxBuffer: 8<<20}));
for(const h of ["c","cpp"]) test(h+" field control matches both historical installs but rejects substitutions",async()=>{
	const client=await nativeCollectionConsumer(h),ir=collectionReviewedIr(),rows=historical.executions.filter(r=>r.profile===h);
	assert.deepEqual(rows.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	const fields=nativeCollectionFields(ir,h,client);
	assert.equal(fields.length,21);assert.equal(new Set(fields).size,21);
	for(const r of rows) assert.equal(nativeCollectionExecution(r,client).executed.checks,r.runs[0].checks);
	for(const edit of [r=>r.runs.pop(),r=>r.runs.forEach(run=>run.loadedLibraries.pop()),r=>{r.relocatedInstallation=false;},r=>{r.faults.native.realLeanExecution=false;}])
	{
		const row=structuredClone(rows[0]);edit(row);assert.throws(()=>nativeCollectionExecution(row,client));
	}
	const renamed=client.replace("case 15: "+(h==="c" ? "p." : "wrong.")+"char_","case 15: other");
	assert.throws(()=>nativeCollectionFields(ir,h,renamed));
	const bad=structuredClone(ir);bad.types.find(t=>t.id==="lean:Records.Primitives").fields.find(f=>f.name==="u32").type.name="int32";
	assert.throws(()=>nativeCollectionFields(bad,h,client));
	assert.throws(()=>nativeCollectionExecution(rows[0],client+"\n"));
});

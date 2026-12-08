/** @file Exercise Perl field acceptance using historical records, without granting candidate credit. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import { perlProofConfigs } from "../../scripts/lib/candidate-perl-proof.mjs";
import { checkPerlRecordObservation,perlRecordFields,perlRecordTitle } from "../../scripts/lib/candidate-perl-record-fields.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p],{maxBuffer: 16<<20});
test("Perl fields use the byte-identical original test and require scalar and nested-record calls",async t=>{
	const d=await mkdtemp(join(tmpdir(),"lb-perl-field-stage-"));t.after(()=>rm(d,{recursive: true,force: true}));
	const name="perl-collections.test.mjs",staged=await stageObservedPackageTest(resolve("."),name,d,d);
	const body=original("tests/"+name);assert.deepEqual(await readFile(staged),body);assert.ok(body.includes('test("'+perlRecordTitle+'"'));
	const source=original("tests/fixtures/collection-consumers/perl.pl").toString(),ir=collectionReviewedIr();assert.equal(perlRecordFields(ir,source).length,21);
	for(const term of ["check(!call('record_inspect'","my $out = call('record_shuffle'"]) assert.throws(()=>perlRecordFields(ir,source.replaceAll(term,"# missing")));
});

test("four distinct Perl ABIs allow only XS wrapper differences in fallback mode",()=>{
	const old=JSON.parse(original("docs/evidence/perl-collections-20260921.json"));
	assert.equal(old.executions.length,8);for(const [i,row] of old.executions.entries())
	{
		const cfg=perlProofConfigs[i%4],api=Object.keys(row.installedFiles).find(f=>f.endsWith("/LeanBridge/Collections.pm"));
		const r={api,native_libraries: row.nativeLibraries,checks: row.checks,calls: row.calls,rejected: row.rejected,primitives: row.primitives,record_types: row.recordTypes,reentrant_arrays: 3,perl: row.perl,threaded: row.threaded,word_bits: 64};
		const expected=checkPerlRecordObservation(row,r,cfg,"prebuilt-only");assert.equal(checkPerlRecordObservation(row,r,cfg,"build-xs"),expected);
		const local=structuredClone(r);local.native_libraries[Object.keys(row.nativeLibraries).find(p=>p.endsWith("/Collections.so"))]="a".repeat(64);
		assert.equal(checkPerlRecordObservation(row,local,cfg,"build-xs"),expected);assert.throws(()=>checkPerlRecordObservation(row,local,cfg,"prebuilt-only"));
		for(const edit of [x=>{x.threaded=!x.threaded;},x=>{x.api="../LeanBridge/Collections.pm";},x=>{x.record_types.pop();},x=>{x.native_libraries[Object.keys(x.native_libraries).find(p=>p.endsWith("/libleanshared.so"))]="f".repeat(64);}])
		{const copy=structuredClone(r);edit(copy);assert.throws(()=>checkPerlRecordObservation(row,copy,cfg,"build-xs"));}
	}
});

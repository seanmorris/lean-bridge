/** @file Exercise Perl field acceptance using historical records, without granting candidate credit. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addPerlRecordCells } from "../../scripts/lib/candidate-perl-callable-cells.mjs";
import { perlFieldOrigin } from "../../scripts/lib/candidate-installed-origin.mjs";
import { perlProofConfigs,perlProofModes } from "../../scripts/lib/candidate-perl-proof.mjs";
import { checkPerlRecordObservation,perlRecordFields,perlRecordTitle,verifyPerlRecordInstall } from "../../scripts/lib/candidate-perl-record-fields.mjs";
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
		const files=Object.fromEntries(Object.entries(row.installedFiles).map(([k,v])=>["lib/perl5/"+k,v]));
		const observed={configuration: cfg,mode: "prebuilt-only",result: r,relocated: true,semantic: expected,interpreter: {executableSha256: row.perlSha256}};
		assert.equal(verifyPerlRecordInstall(row,observed,files),expected);assert.throws(()=>verifyPerlRecordInstall(row,{...observed,relocated: false},files));
		assert.throws(()=>verifyPerlRecordInstall(row,observed,{...files,["lib/perl5/"+r.api]: {sha256: sha256("elsewhere")}}));
		const local=structuredClone(r);local.native_libraries[Object.keys(row.nativeLibraries).find(p=>p.endsWith("/Collections.so"))]="a".repeat(64);
		assert.equal(checkPerlRecordObservation(row,local,cfg,"build-xs"),expected);assert.throws(()=>checkPerlRecordObservation(row,local,cfg,"prebuilt-only"));
		for(const edit of [x=>{x.threaded=!x.threaded;},x=>{x.api="../LeanBridge/Collections.pm";},x=>{x.record_types.pop();},x=>{x.native_libraries[Object.keys(x.native_libraries).find(p=>p.endsWith("/libleanshared.so"))]="f".repeat(64);}])
		{const copy=structuredClone(r);edit(copy);assert.throws(()=>checkPerlRecordObservation(row,copy,cfg,"build-xs"));}
	}
});

test("a complete four-ABI record fixture yields only 42 field coordinates; a partial or substituted build yields none",()=>{
	const suite="perl-collections",l=perlFieldOrigin(1,2),h=sha256("historical-control"),paths=["ordinary-source","reviewed-ir"];
	const src=original("tests/fixtures/collection-consumers/perl.pl").toString(),old=JSON.parse(original("docs/evidence/perl-collections-20260921.json")).executions;
	const rows=paths.map(path=>{
		const reports=old.filter(r=>r.path===path),[r]=reports,positions=perlRecordFields(collectionReviewedIr(),src);
		const installs=perlProofConfigs.flatMap((configuration,i)=>perlProofModes.map(mode=>{
			const op=mode==="prebuilt-only" ? "prebuilt-xs" : "generated-xs-only";
			return {configuration,mode,interpreter: reports[i].perlSha256,semantic: sha256(configuration),operations: [op,op]};
		}));return {path,packages: r.packages,receipt: r.receiptSha256,model: r.modelSha256,binding: r.bindingIrSha256,sourceTree: r.sourceTreeSha256,positions,installs};
	});
	const evidence=Object.fromEntries(["first","second"].map(p=>[p,Object.fromEntries(paths.map(r=>[r,Array.from({length: 8},(_,i)=>sha256(r+p+i))]))]));
	const pass={report: h,tap: h},hosted={run: l.run,job: l.job,attempt: 1,upload: 7,digest: "sha256:"+h,bytes: 100,conclusion: "success"};
	const data={schemaVersion: 1,scope: l.scope,candidate: corpusCandidate,verifier: l.verifier,log: h,comparison: h,test: sha256(original("tests/"+suite+".test.mjs")),caller: sha256(src),rows,hosted,evidence,originals: {first: pass,second: pass}};
	const project=(m,r)=>{const raw=canonicalJson(r),pin={run: l.run,job: l.job,sha256: sha256(raw),voComment: 1,upload: hosted.upload,digest: hosted.digest};
		return addPerlRecordCells(m,{candidate: corpusCandidate,perlRecordFields: pin},s=>{assert.equal(s,suite);return raw;});};
	const m=new Map();assert.equal(addPerlRecordCells(m,{},()=>assert.fail()),0);assert.equal(project(m,data),42);assert.ok([...m.keys()].every(k=>k.startsWith("perl/") && k.endsWith("/field")));
	for(const edit of [r=>r.rows[1].installs.pop(),r=>{r.rows[0].installs[1].semantic=h;},r=>{r.hosted.job++;},r=>r.evidence.first["ordinary-source"].pop(),r=>{r.rows[0].packages[0].name="LeanBridge-Callables";}])
	{const bad=structuredClone(data),empty=new Map();edit(bad);assert.throws(()=>project(empty,bad));assert.equal(empty.size,0);}
});

/** @file Historical CPAN observations exercise verifier boundaries; they never qualify the release candidate. */
import assert from "node:assert/strict";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath,pathToFileURL } from "node:url";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { checkPerlCallableTap,checkPerlPrimitiveResult,perlPrimitivePositions } from "../../scripts/lib/candidate-perl-callables.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url)),read=p=>readFile(join(root,p),"utf8");
test("Perl scope requires the actual public comparison, failure and recovery for each primitive",async()=>{
	const caller=await read("tests/fixtures/callable-consumers/perl.pl"),ir=callableReviewedIr();
	const positions=perlPrimitivePositions(ir,caller);assert.equal(positions.length,19);
	assert.ok(positions.every(p=>p.positions.length===4));assert.throws(()=>perlPrimitivePositions({...ir,declarations: []},caller));
	for(const s of ["['float64', 'float', ","eq $changed, 'callback result'","check(!defined($value), 'Unit')","rejected(sub { $make->($bad) }, $expected)","18446744073709551615","16 * 1024 * 1024 + 1"])
		assert.throws(()=>perlPrimitivePositions(ir,caller.replaceAll(s,"absent")));
});

test("four historical interpreter configurations match their own public ABI, never their sibling's",async()=>{
	const old=JSON.parse(await read("docs/evidence/perl-callables-20260918.json")).executions;
	const tools=JSON.parse(await read("docs/evidence/candidate-226b7fe8/perl-proof-four-abi.json")).routes[0].installs;
	for(const {configuration,result} of old)
	{
		const {interpreter}=tools.find(i=>i.configuration===configuration);
		const check=(r,a=[result.abi,result.abi])=>checkPerlPrimitiveResult(configuration,interpreter,r,a);
		check(result);assert.throws(()=>check(result,[result.abi]));assert.throws(()=>check(result,[result.abi,old.find(x=>x.configuration!==configuration).result.abi]));
		for(const edit of [r=>{r.wordBits=32;},r=>{r.hostVersion="5.42.0";},r=>r.primitives.pop(),r=>{r.primitives[0]=r.primitives[1];},r=>{r.primitives[3].validCases=0;},r=>{r.primitives[5].rejectedCases=1;},r=>{r.abiKey="0".repeat(64);}])
		{
			const copy=structuredClone(result);edit(copy);assert.throws(()=>check(copy));
		}
	}
	// These historical single-ABI packages are NOT the one four-ABI archive.
	assert.equal(new Set(old.map(r=>r.packages.find(p=>p.role==="runtime").artifacts[0].sha256)).size,4);
});

test("both original Perl tests must finish, including the negative compiler control",async()=>{
	const src=await read("tests/perl-callables.test.mjs"),titles=[...src.matchAll(/^test\("([^"]+)"/gmu)].map(m=>m[1]);assert.equal(titles.length,2);
	const tap="TAP version 13\n"+titles.map((t,i)=>"# Subtest: "+t+"\nok "+(i+1)+" - "+t+"\n").join("")+"1..2\n# tests 2\n# suites 0\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1.5\n";
	checkPerlCallableTap(tap);for(const t of [tap.replace("ok 2","not ok 2"),tap.replace("1..2","1..1"),tap.replace(titles[1],titles[0]),tap+"# SKIP\n"]) assert.throws(()=>checkPerlCallableTap(t));
});

test("stage the exact original Perl test and preserve its caller while selecting all four producer ABIs",async t=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-perl-stage-check-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
	const name="perl-callables.test.mjs",staged=await stageObservedPackageTest(root,name,scratch,scratch);
	assert.deepEqual(await readFile(staged),await readFile(join(root,"tests",name)));
	const helper=await import(pathToFileURL(join(scratch,"tests/helpers/copied-fixture-install.mjs")));
	const original=await import("./copied-fixture-install.mjs");assert.equal(helper.installCopiedConsumer,original.installCopiedConsumer);
	const saved=process.env.LEAN_BRIDGE_PERLS;t.after(()=>{if(saved===undefined) delete process.env.LEAN_BRIDGE_PERLS;else process.env.LEAN_BRIDGE_PERLS=saved;});
	process.env.LEAN_BRIDGE_PERLS='["/usr/bin/perl"]';assert.throws(()=>helper.nativeFixtureEnvironment(["perl"]));
	const paths=["/a/perl","/b/perl","/c/perl","/d/perl"];process.env.LEAN_BRIDGE_PERLS=JSON.stringify(paths);
	assert.deepEqual(JSON.parse(helper.nativeFixtureEnvironment(["perl"]).LEAN_BRIDGE_PERLS),paths);
});

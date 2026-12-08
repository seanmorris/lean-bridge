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
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addPerlCallableCells } from "../../scripts/lib/candidate-perl-callable-cells.mjs";
import { addPerlIdentityCells } from "../../scripts/lib/candidate-perl-identity.mjs";
import { directIdentitySource } from "../../scripts/lib/candidate-callable-identity.mjs";
import { installedSuiteLanes } from "../../scripts/lib/candidate-installed-origin.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { perlProofConfigs,perlProofModes } from "../../scripts/lib/candidate-perl-proof.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url)),read=p=>readFile(join(root,p),"utf8");
test("direct Perl identity requires both build passes, every relocation trace, and the public post-close and re-entry probes",async()=>{
	const dir="docs/evidence/candidate-226b7fe8/",name="direct-callable-identity-perl";
	const [ledger,base,receipt]=await Promise.all(["ledger","perl-callables",name].map(async n=>JSON.parse(await read(dir+n+".json"))));
	const project=(r,exact=new Map())=>{
		const raw=Buffer.from(canonicalJson(r)),pin={...ledger.perlIdentity,sha256: sha256(raw)};
		const result=addPerlIdentityCells(exact,{...ledger,perlIdentity: pin},k=>k===name ? raw : Buffer.from(canonicalJson(base)));
		assert.equal(result,4);return [...exact.keys()].sort();
	};
	assert.deepEqual(project(receipt),["perl/callback/ordinary-source/parameter","perl/callback/reviewed-ir/parameter","perl/closure/ordinary-source/result","perl/closure/reviewed-ir/result"]);
	for(const edit of [r=>r.routes.pop(),r=>r.routes[1].passes.pop(),r=>r.routes[0].passes[0].traces.reverse(),r=>{r.routes[0].passes[0].contract.callback.position="result";},r=>{r.routes[0].passes[0].observation.validCases=0;}])
	{
		const changed=structuredClone(receipt),empty=new Map();edit(changed);assert.throws(()=>project(changed,empty));assert.equal(empty.size,0);
	}
	const caller=await read("tests/fixtures/callable-consumers/perl.pl");assert.equal(directIdentitySource("perl",caller),base.caller);
	for(const source of [caller.replaceAll("$closure->closed","0"),caller.replaceAll("sub { $closure->call","sub { 1 || $closure->call")]) assert.throws(()=>directIdentitySource("perl",source));
});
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

test("CPAN primitive credit is atomic and never multiplies routes, ABIs, modes or repeated builds",async()=>{
	const old=JSON.parse(await read("docs/evidence/perl-callables-20260918.json")).executions,source=await read("tests/fixtures/callable-consumers/perl.pl");
	const l=installedSuiteLanes.perl,h=sha256("control"),routes=["ordinary-source","reviewed-ir"],positions=perlPrimitivePositions(callableReviewedIr(),source);
	const rows=routes.map(path=>{
		const r=old.find(x=>x.path===path),installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>{
			const e=old.find(v=>v.path===path && v.configuration===configuration),op=mode==="prebuilt-only" ? "prebuilt-xs" : "generated-xs-only";
			return {configuration,mode,abi: e.result.abiKey,interpreter: sha256(configuration),stdout: sha256(canonicalJson(e.result)),operations: [op,op]};
		}));return {path,packages: r.packages,receipt: r.receiptSha256,model: r.modelSha256,binding: r.bindingIrSha256,sourceTree: r.sourceTreeSha256,positions,installs};
	});
	const evidence=Object.fromEntries(["first","second"].map(p=>[p,Object.fromEntries(routes.map(r=>[r,Array.from({length: 8},(_,i)=>sha256(r+p+i))]))]));
	const pass={report: h,tap: h},hosted={run: l.run,job: l.job,attempt: 1,upload: 7,digest: "sha256:"+h,bytes: 100};
	const test=sha256(await read("tests/perl-callables.test.mjs")),caller=sha256(source);
	const r={schemaVersion: 1,scope: "installed-four-abi-perl-primitive-callables",candidate: corpusCandidate,verifier: l.verifier,log: h,comparison: h,test,caller,rows,hosted,evidence,originals: {first: pass,second: pass}};
	const joinRows=(map,v)=>{
		const raw=canonicalJson(v),pin={sha256: sha256(raw),voComment: 1,upload: 7,digest: hosted.digest};
		return addPerlCallableCells(map,{candidate: corpusCandidate,perlCallables: pin},()=>raw);
	};
	const map=new Map();assert.equal(addPerlCallableCells(map,{candidate: corpusCandidate},()=>assert.fail()),0);assert.equal(joinRows(map,r),152);
	assert.ok(map.has("perl/unit/ordinary-source/callback-parameter"));assert.ok(!map.has("perl/callback/reviewed-ir/parameter"));
	for(const edit of [v=>v.rows[1].installs.pop(),v=>v.evidence.second["reviewed-ir"].pop(),v=>{v.rows[0].installs[1].operations=["prebuilt-xs","prebuilt-xs"];},v=>{v.rows[1].positions[0].positions.pop();},v=>{v.hosted.job=1;}])
	{
		const m=new Map(),copy=structuredClone(r);edit(copy);assert.throws(()=>joinRows(m,copy));assert.equal(m.size,0);
	}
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

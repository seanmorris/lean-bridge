/** @file Validate sparse staging, reusable four-ABI controls and strict separation of alias and payload. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {candidateProbeTestRoot} from "./candidate-probe-test-root.mjs";
import {pathToFileURL} from "node:url";
import {test} from "node:test";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {perlProofConfigs} from "../../scripts/lib/candidate-perl-proof.mjs";
import {addPerlStructuredCells} from "../../scripts/lib/candidate-perl-callable-cells.mjs";
import {perlStructuredOrigin,checkInstalledSuiteOrigin} from "../../scripts/lib/candidate-installed-origin.mjs";
import {perlStructuredTitle,perlStructuredPositions,structuredPerlCaller,verifyPerlStructuredInstall} from "../../scripts/lib/candidate-perl-structured.mjs";
import {structuredCallableReviewedIr} from "./structured-callable-fixture.mjs";
import {checkPerlStructuredAssertions,perlStructuredDocumentationExample} from "./perl-structured-callable-fixture.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p],{maxBuffer: 8<<20});
const name="perl-structured-callables.test.mjs",helper="perl-structured-callable-acceptance.mjs";
test("the observer stages the original Perl test and its nested acceptance helper byte-for-byte",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-perl-structured-stage-"));t.after(()=>rm(dir,{recursive: true}));
	const fixture="perl-structured-callable-fixture.mjs";
	const root=await candidateProbeTestRoot(dir,name,[helper,"perl-structured-callable-install.mjs",fixture],sha256(original("tests/helpers/"+fixture)));
	const f=await stageObservedPackageTest(root,name,dir,join(dir,"archive"));
	assert.deepEqual(await readFile(f),original("tests/"+name));
	assert.deepEqual(await readFile(join(dir,"tests/helpers",helper)),original("tests/helpers/"+helper));
	const env={...process.env};delete env.LEAN_BRIDGE_PERL_STRUCTURED_CALLABLE_TEST;delete env.NODE_TEST_CONTEXT;
	const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",f],{env,encoding: "utf8"});
	assert.ok(tap.includes("ok 1 - "+perlStructuredTitle+" # SKIP"));assert.match(tap,/# fail 0\n/u);
	assert.deepEqual(await readFile(join(dir,"tests/helpers/perl-structured-callable-install.mjs")),original("tests/helpers/perl-structured-callable-install.mjs"));
	const guide=original("docs/consume/perl.md").toString(),staged=await import(pathToFileURL(join(dir,"tests/helpers/perl-structured-callable-fixture.mjs")).href);
	const historical=await import(pathToFileURL(join(root,"tests/helpers",fixture)).href);
	assert.throws(()=>historical.perlStructuredDocumentationExample(guide));const example=staged.perlStructuredDocumentationExample(guide);
	assert.deepEqual(perlStructuredDocumentationExample(guide),example);
	for(const bad of [guide.replace("save `structured-example.pl`:","a fragment:"),guide.replace("save `structured-example.pl`:","save `structured-example.pl`:\nsave `structured-example.pl`:"),guide.replace("use LeanBridge::Structured;\n\nmy $rows","use LeanBridge::Wrong;\n\nmy $rows")]) assert.throws(()=>staged.perlStructuredDocumentationExample(bad));
	assert.equal(example.stdout,"copied\n2\n");await checkPerlStructuredAssertions("/usr/bin/perl");
});
test("the original Perl callable checks actual copied arguments and replies; aliases in the borrowed callback are records",()=>{
	const {caller}=structuredPerlCaller(n=>original("tests/fixtures/structured-callable-consumers/"+n));
	const ir=structuredCallableReviewedIr(),scope=perlStructuredPositions(ir,caller.toString());
	assert.equal(scope.reduce((n,s)=>n+s.positions.length,0),30);
	assert.deepEqual(scope.find(s=>s.shape==="alias").positions,["parameter","result"]);
	for(const term of ["same($_[0], $value, 1);","return ++$step == 1 ? $other : $third;","invalid input rejected before callback"])
		assert.throws(()=>perlStructuredPositions(ir,caller.toString().replaceAll(term,"unobserved")));
});
test("stored historical ABI controls validate both install modes, not candidate acceptance",()=>{
	const old=JSON.parse(original("docs/evidence/perl-structured-callables-20260925.json")).reports;
	const {sources}=structuredPerlCaller(n=>original("tests/fixtures/structured-callable-consumers/"+n));
	for(const [i,ref] of old.entries())
	{
		assert.deepEqual(ref.consumerSourceHashes,sources);const configuration=perlProofConfigs[i%4];
		const values=Object.fromEntries(["schemaVersion","checks","calls","rejected","shapes","hostVersion","wordBits","abi","abiKey"].map(k=>[k,ref[k]]));
		const result={...values,api: ref.apiPath,nativeLibraries: {...ref.nativeLibraries}},files=Object.fromEntries(Object.entries(ref.installedFiles).map(([p,v])=>["lib/perl5/"+p,v]));
		const row={configuration,mode: "prebuilt-only",result,semantic: sha256(canonicalJson(values)),relocated: true,interpreter: {executableSha256: ref.perlSha256}};
		assert.equal(verifyPerlStructuredInstall(ref,row,files),row.semantic);
		const xs=Object.keys(ref.nativeLibraries).find(p=>p.endsWith("/Structured.so")),fixtureHash=sha256("different XS");
		result.nativeLibraries[xs]=fixtureHash;assert.throws(()=>verifyPerlStructuredInstall(ref,row,files));
		row.mode="build-xs";assert.throws(()=>verifyPerlStructuredInstall(ref,row,files));
		files["lib/perl5/"+xs]={...files["lib/perl5/"+xs],sha256: fixtureHash};assert.equal(verifyPerlStructuredInstall(ref,row,files),row.semantic);
		for(const mutate of [r=>{r.relocated=false;},r=>{r.result.shapes.pop();},r=>{r.result.nativeLibraries[Object.keys(ref.nativeLibraries).find(p=>p.endsWith("/libleanshared.so"))]=fixtureHash;}])
		{const bad=structuredClone(row);mutate(bad);assert.throws(()=>verifyPerlStructuredInstall(ref,bad,files));}
	}
});

test("only the 52 new Perl structured coordinates can be admitted; no incomplete arm earns credit",()=>{
	const old=JSON.parse(original("docs/evidence/perl-structured-callables-20260925.json")).reports,paths=["ordinary-source","reviewed-ir"];
	const {caller}=structuredPerlCaller(n=>original("tests/fixtures/structured-callable-consumers/"+n)),positions=perlStructuredPositions(structuredCallableReviewedIr(),caller.toString());
	const l=perlStructuredOrigin(101,102),h=sha256("control"),rows=paths.map(path=>{
		const refs=old.filter(r=>r.path===path),[r]=refs;
		const installs=perlProofConfigs.flatMap((configuration,i)=>["prebuilt-only","build-xs"].map(mode=>{
			const op=mode==="build-xs"?"generated-xs-only":"prebuilt-xs";
			return {configuration,mode,semantic: sha256(canonicalJson(refs[i].abi)),interpreter: refs[i].perlSha256,operations: [op,op]};
		}));
		return {path,packages: r.packages,receipt: r.receiptSha256,model: r.modelSha256,binding: r.bindingIrSha256,sourceTree: r.sourceTreeSha256,positions,installs};
	});
	const proofs=pass=>Object.fromEntries(paths.map(p=>[p,Array.from({length: 8},(_,i)=>sha256(pass+p+i))]));
	const hosted={run: l.run,job: l.job,attempt: 1,upload: 103,digest: "sha256:"+h,bytes: 1024,conclusion: "success"};
	const originalRecord={schemaVersion: 1,scope: l.scope,candidate: corpusCandidate,verifier: l.verifier,test: sha256(original("tests/"+name)),caller: sha256(caller),originals: {first: {tap: h,report: h},second: {tap: h,report: h}},rows,evidence: {first: proofs("first"),second: proofs("second")},hosted,log: h,comparison: h};
	const from=(m,s)=>{const raw=canonicalJson(s);return addPerlStructuredCells(m,{candidate: corpusCandidate,perlStructuredCallbacks: {sha256: sha256(raw),run: l.run,job: l.job,upload: hosted.upload,digest: hosted.digest,voComment: 1}},()=>raw);};
	const prior=()=>new Map(paths.flatMap(p=>["array","record"].flatMap(s=>["parameter","result"].map(q=>[["perl",s,p,q].join("/"),{evidence: "perl-collection-exports"}]))));
	assert.equal(addPerlStructuredCells(new Map(),{},()=>assert.fail()),0);
	const m=prior();assert.equal(from(m,originalRecord),52);assert.equal(m.size,60);assert.throws(()=>from(m,originalRecord));
	assert.throws(()=>from(new Map(),originalRecord));
	for(const change of [r=>r.rows[1].installs.pop(),r=>r.rows[0].positions.at(-1).positions.push("callback-parameter"),r=>{r.hosted.conclusion="failure";},r=>{r.rows[1].installs[1].semantic=h;},r=>{r.scope="installed-four-abi-perl-record-fields";}])
	{const bad=structuredClone(originalRecord);change(bad);const m=prior();assert.throws(()=>from(m,bad));assert.equal(m.size,8);}
	// A successful, but different, CPAN tag cannot authenticate this suite.
	const repo={full_name: "seanmorris/lean-bridge"},run={id: l.run,repository: repo,head_repository: repo,head_sha: l.verifier,head_branch: "ci/vo1224-perl-collections/"+l.verifier,path: ".github/workflows/candidate-native-delivery.yml",event: "create",run_attempt: 1,status: "completed",conclusion: "success"};
	assert.throws(()=>checkInstalledSuiteOrigin(l,l.only,run,{},{}));
});

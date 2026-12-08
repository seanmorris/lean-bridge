/** @file Historical reports and deliberately damaged callers test the verifier, never the release candidate. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { checkInstalledFieldsOrigin,installedFieldLane } from "../../scripts/lib/candidate-installed-fields-origin.mjs";
import { addComponentFieldCells } from "../../scripts/lib/candidate-component-field-cells.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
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

test("component provenance cannot substitute the other job, a previous corpus workflow, or missing toolchain setup",()=>{
	const host="php-native",lane=installedFieldLane(host),v=lane.verifier,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: lane.run,run_attempt: 1,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/candidate-component-fields.yml",status: "in_progress",head_branch: lane.prefix+v,head_sha: v};
	const steps=["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native tools","Install downstream PHP and Composer","Build twice and run the installed collection caller","Retain the original archives and installed reports"].map(name=>({name,status: "completed",conclusion: "success"}));
	const job={id: lane.jobs[host],run_id: lane.run,run_attempt: 1,head_sha: v,name: "Installed php-native record fields",status: "completed",conclusion: "success",labels: ["ubuntu-24.04"],started_at: "2026-12-08T00:00:00Z",completed_at: "2026-12-08T00:20:00Z",steps};
	const a={id: 7,name: "candidate-php-collections-"+corpusCandidate+"-"+v,digest: "sha256:"+"a".repeat(64),expired: false,size_in_bytes: 10,created_at: "2026-12-08T00:19:00Z",workflow_run: {id: run.id,head_sha: v}};
	checkInstalledFieldsOrigin(host,run,job,a);
	for(const [x,y,z] of [[{...run,path: ".github/workflows/candidate-php-corpus.yml"},job,a],[run,{...job,id: lane.jobs["wit-wasi"]},a],[run,{...job,steps: steps.filter(s=>!s.name.startsWith("Install downstream"))},a],[run,job,{...a,name: a.name.replace("php-collections","wit-collections")} ]])
		assert.throws(()=>checkInstalledFieldsOrigin(host,x,y,z));
});

test("the independent ledger joins 32 new PHP field cases and refuses repinned, partial and misattributed observations",()=>{
	const suite="php-collections",host="php-native",lane=installedFieldLane(host),digest=sha256("synthetic test control");
	const fixture=JSON.parse(original("docs/evidence/php-native-collections-20260922.json"));
	const sourceInputs=Object.fromEntries(["tests/fixtures/collection-consumers/php.php","tests/helpers/php-collection-fixture.mjs","docs/php.md"].map(p=>[p,sha256(original(p))]));
	const routes=fixture.executions.map(row=>{
		const facts=phpCorpusFacts(suite,row,row.php.packageReceipt,"",php);facts.fields=componentRecordFields(suite,collectionReviewedIr(),php.phpCollectionConsumer("strict",row.path));
		return {path: row.path,model: row.modelSha256,bindingIr: row.bindingIrSha256,runtime: row.packages[0].runtimeIdentity,receipt: row.receiptSha256,sourceTree: row.sourceTreeSha256,archive: row.packages[0].artifacts[0],facts};
	});
	const hosted={run: lane.run,job: lane.jobs[host],attempt: 1,upload: 1234,digest: "sha256:"+digest,conclusion: "success",bytes: 123};
	const r={schemaVersion: 1,scope: "installed-component-record-fields",candidate: corpusCandidate,verifier: lane.verifier,host,hosted,test: sha256(original("tests/php-collections.test.mjs")),sourceInputs,routes,log: digest,comparison: digest,originals: {first: {tap: digest,report: digest},second: {tap: digest,report: digest}}};
	const project=(record,badOverlap=false)=>{
		const exact=new Map();for(const path of ["ordinary-source","reviewed-ir"]) for(const shape of ["bool","array","int","nat","string"])
			exact.set([host,shape,path,"field"].join("/"),{evidence: badOverlap ? "another-suite" : "component-oracle-shop-"+path});
		const raw=Buffer.from(canonicalJson(record)),pin={sha256: sha256(raw),digest: hosted.digest,upload: hosted.upload,voComment: 1};
		return addComponentFieldCells(exact,{candidate: corpusCandidate,componentFieldCorpus: {[suite]: pin}},()=>raw);
	};
	assert.equal(project(r),32);assert.throws(()=>project(r,true));
	for(const edit of [x=>x.routes.pop(),x=>{x.sourceInputs["docs/php.md"]=digest;},x=>{x.routes[0].facts.sources.strict=x.routes[0].facts.sources.weak;},x=>x.routes[1].facts.fields.pop(),x=>{x.hosted.job=lane.jobs["wit-wasi"];}])
	{const bad=structuredClone(r);edit(bad);assert.throws(()=>project(bad));}
});

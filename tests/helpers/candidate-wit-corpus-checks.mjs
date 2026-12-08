/** @file Cheap WIT staging and loader controls; these are not candidate-level execution evidence. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile,mkdir,mkdtemp,readFile,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { observeWitCaller,witLoadedFiles } from "../../scripts/lib/candidate-wit-relocation.mjs";
import { checkWitStructuredLibraries,witSuites } from "../../scripts/lib/candidate-wit-corpus.mjs";
import { addWitCorpusCells } from "../../scripts/lib/candidate-wit-cells.mjs";
import { addComponentOracleCells } from "../../scripts/lib/candidate-component-oracle-cells.mjs";
import { checkInstalledSuiteOrigin,installedSuiteLanes,witSuiteLane } from "../../scripts/lib/candidate-installed-origin.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { witPositionFacts } from "../../scripts/lib/candidate-wit-positions.mjs";
import { compileCopiedWitModel } from "../../src/backends/wit/copied-model.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { witCallableSignatures } from "./wit-callable-fixture.mjs";
import { witCallableConsumer } from "./wit-callable-consumer.mjs";
import { compoundReviewedIr } from "./compound-source-fixture.mjs";
import { witCompoundConsumer } from "./wit-compound-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { witStructuredConsumer } from "./wit-structured-callable-fixture.mjs";

test("structured library records retain the package-relative path and digest on both routes",async()=>{
	const d=JSON.parse(await readFile(new URL("../../docs/evidence/wit-structured-callables-20260925.json",import.meta.url)));
	for(const row of d.report.reports)
	{
		const libs=Object.fromEntries(Object.values(row.libraries).map(v=>[v.path,v.sha256]));
		const result={...row.result}; delete result.libraries;
		checkWitStructuredLibraries(row,libs,result);
		for(const change of [r=>{r.libraries["libwasmtime.so"]=libs["lib/libwasmtime.so"];},r=>{r.libraries["libwasmtime.so"].path="other/libwasmtime.so";},r=>{r.repeatedExecution.checks--;},r=>{delete r.installedFiles["lib/libwasmtime.so"];}])
		{
			const copy=structuredClone(row);change(copy);assert.throws(()=>checkWitStructuredLibraries(copy,libs,result));
		}
	}
});

test("WIT upload identity cannot be borrowed from a sibling suite, another run or another host",()=>{
	const lane=installedSuiteLanes.wit,suite="wit-callables",repo={full_name: "seanmorris/lean-bridge"};
	const run={id: lane.run,head_sha: lane.verifier,repository: repo,head_repository: repo,path: ".github/workflows/"+lane.workflow,event: "create",head_branch: "ci/vo1224-wit-corpus/"+lane.verifier,run_attempt: 1,status: "completed",conclusion: "failure"};
	const steps=[...lane.setup,"Retain "+suite+" originals",lane.execution].map(name=>({name,conclusion: name===lane.execution ? "failure" : "success"}));
	const job={id: lane.job,head_sha: lane.verifier,run_id: run.id,run_attempt: 1,name: lane.title,labels: ["ubuntu-24.04"],status: "completed",conclusion: "failure",steps,started_at: "2026-12-08T00:00:00Z",completed_at: "2026-12-08T01:00:00Z"};
	const a={name: "candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier,workflow_run: {id: run.id,head_sha: lane.verifier},expired: false,digest: "sha256:"+sha256("original"),id: 1,size_in_bytes: 1,created_at: "2026-12-08T00:10:00Z"};
	checkInstalledSuiteOrigin(lane,suite,run,job,a);
	assert.throws(()=>checkInstalledSuiteOrigin(lane,"wit-compounds",run,job,a));
	assert.throws(()=>checkInstalledSuiteOrigin(installedSuiteLanes.php,suite,run,job,a));
	assert.throws(()=>checkInstalledSuiteOrigin(lane,suite,{...run,head_branch: "master"},job,a));
	assert.throws(()=>checkInstalledSuiteOrigin(lane,suite,run,job,{...a,workflow_run: {...a.workflow_run,id: 42}}));
	const selected="wit-structured-callables",retry=witSuiteLane(selected);
	assert.equal(witSuiteLane(suite),lane); assert.equal(witSuiteLane("wit-compounds"),lane);
	assert.throws(()=>checkInstalledSuiteOrigin(retry,suite,run,job,a));
	assert.throws(()=>checkInstalledSuiteOrigin(retry,selected,run,job,a));
	const rr={...run,id: retry.run,head_sha: retry.verifier,head_branch: "ci/vo1224-wit-structured/"+retry.verifier};
	const jj={...job,id: retry.job,run_id: rr.id,head_sha: retry.verifier,steps: [...retry.setup,"Retain "+selected+" originals",retry.execution,"Retain wit-callables originals","Retain wit-compounds originals"].map(name=>({name,conclusion: ["Retain wit-callables originals","Retain wit-compounds originals"].includes(name) ? "skipped" : name===retry.execution ? rr.conclusion : "success"}))};
	const aa={...a,name: "candidate-"+selected+"-"+corpusCandidate+"-"+retry.verifier,workflow_run: {id: rr.id,head_sha: retry.verifier}};
	checkInstalledSuiteOrigin(retry,selected,rr,jj,aa);
	assert.throws(()=>checkInstalledSuiteOrigin(retry,selected,rr,{...jj,steps: jj.steps.slice(0,-1)},aa));
});

test("WIT ledger adds only the witnessed positions and preserves every prior two-library witness",async()=>{
	const structured=structuredCallableReviewedIr(),cases=[
		["wit-callables",callableReviewedIr(witCallableSignatures),await witCallableConsumer()]
		, ["wit-compounds",compoundReviewedIr(),await witCompoundConsumer()]
		, ["wit-structured-callables",structured,await witStructuredConsumer(compileCopiedWitModel(structured,{},{callables: true}))]
	];
	const h=sha256("control"),pass={tap: h,report: h},receipts={},pins={};
	for(const [i,[suite,ir,src]] of cases.entries())
	{
		const lane=witSuiteLane(suite),name=suite==="wit-structured-callables" ? "structured" : suite.slice(4),sources={};
		const libraries=Object.fromEntries([name,name+"_wasmtime","component_ab3","lean_bridge_native","leanshared","wasmtime"].map(s=>["lib/lib"+s+".so",h]));
		const rows=["ordinary-source","reviewed-ir"].map(path=>{
			sources[path]=sha256(src);
			const archive={path: "archives/"+name+"-1.0.0-wit-wasi.tar.gz",bytes: 5,sha256: sha256(suite+path)};
			const output=name==="compounds" ? {wasmTools: h,calls: 101,rejected: 81} : {result: {checks: 47000,shapes: 8,callbacks: 2300,rejected: 52}};
			const facts={caller: sha256(src),binary: h,compiler: h,libraries,checks: 47000,...output};
			return {path,profile: "wit-wasi",archive,receipt: h,binding: h,model: h,sourceTree: h,runtime: h,component: h,inner: h,facts};
		});
		const testHash=sha256(await readFile(new URL("../"+suite+".test.mjs",import.meta.url)));
		const hosted={upload: i+1,digest: "sha256:"+h,attempt: 1,conclusion: "failure",bytes: 12};
		const raw=canonicalJson({schemaVersion: 1,scope: "installed-native-wit-corpus",suite,candidate: corpusCandidate,run: lane.run,job: lane.job,verifier: lane.verifier,test: testHash,sources,originals: {first: pass,second: pass},rows,positions: witPositionFacts(suite,ir,src),comparison: h,log: h,hosted});
		receipts["native-"+suite]=raw;pins[suite]={sha256: sha256(raw),upload: i+1,digest: hosted.digest,voComment: 1};
	}
	const original=new Map(),dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const originals=Object.fromEntries(await Promise.all(["ledger",...["ordinary-source","reviewed-ir"].flatMap(r=>["shop","telemetry"].map(l=>"component-oracle-"+l+"-"+r))].map(async k=>[k,await readFile(new URL(k+".json",dir))])));
	addComponentOracleCells(original,JSON.parse(originals.ledger),k=>originals[k]);
	const collect=(m,p)=>addWitCorpusCells(m,{candidate: corpusCandidate,witCorpus: p},k=>receipts[k]);
	const all=new Map(original),newCount=collect(all,pins);assert.equal(collect(new Map(),{}),0);assert.equal(collect(new Map(),pins),224);
	assert.equal(newCount,150); // 74 of the full corpus's positions already belong to both oracle libraries.
	assert.equal(newCount,[...all.values()].filter(v=>v.evidence.startsWith("native-wit-")).length);
	for(const [id,prior] of original) assert.deepEqual(all.get(id),prior);
	const only=new Map(original);collect(only,{"wit-callables": pins["wit-callables"]});
	assert.ok(only.has("wit-wasi/closure/reviewed-ir/result") && !only.has("wit-wasi/list/reviewed-ir/callback-result"));
	assert.ok(all.has("wit-wasi/list/reviewed-ir/callback-result") && !all.has("wit-wasi/alias/reviewed-ir/callback-result"));
	assert.ok(!all.has("php-native/list/reviewed-ir/callback-result"));
	const bad=new Map(original); assert.throws(()=>collect(bad,{...pins,"wit-structured-callables": pins["wit-callables"]}));assert.deepEqual(bad,original);
});

test("WIT claims need the actual value comparison and the shipped public signature",async()=>{
	const structured=structuredCallableReviewedIr(),cases=[
		["wit-callables",callableReviewedIr(witCallableSignatures),await witCallableConsumer(),"equal(&input.value, &result.value)",19]
		, ["wit-compounds",compoundReviewedIr(),await witCompoundConsumer(),"value output = run(name, &input); equal(&output, &expected)",4]
		, ["wit-structured-callables",structured,await witStructuredConsumer(compileCopiedWitModel(structured,{},{callables: true})),"equal(&expected, &output.value)",8]
	];
	for(const [suite,ir,source,comparison,n] of cases)
	{
		const facts=witPositionFacts(suite,ir,source);assert.equal(facts.scope.length,n);
		assert.throws(()=>witPositionFacts(suite,ir,source.replaceAll(comparison,"ignored")));
		assert.throws(()=>witPositionFacts(suite,{...ir,declarations: []},source));
		if(n===8) assert.deepEqual(facts.scope.at(-1).positions,["parameter","result"]);
	}
});

test("only the WIT callback suites receive a relocation hook; all candidate tests remain unchanged",async()=>{
	const root=fileURLToPath(new URL("../../",import.meta.url)),tmp=await mkdtemp(join(tmpdir(),"lb-wit-stage-check-"));
	try
	{
		for(const suite of Object.keys(witSuites))
		{
			const name=suite+".test.mjs",dir=join(tmp,suite),file=await stageObservedPackageTest(root,name,dir,tmp);
			assert.deepEqual(await readFile(file),await readFile(join(root,"tests",name)));
			const policy=await readFile(join(dir,"tests/helpers/copied-fixture-install.mjs"),"utf8");
			assert.equal(policy.includes("import {observeWitCaller as observe}"),suite!=="wit-compounds");
		}
	}
	finally
	{ await rm(tmp,{recursive: true,force: true}); }
});

test("a moved executable must actually load all six libraries from its own package",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-wit-real-loader-"));
	try
	{
		const root=join(scratch,"wit-wasi"),folder=join(scratch,"evidence"),dir=join(folder,"ordinary-source"),handoff=join(dir,"handoff");
		const name="callables-1.0.0-wit-wasi",installed=join(root,name),lib=join(installed,"lib");
		await mkdir(lib,{recursive: true}); await mkdir(handoff,{recursive: true});
		await writeFile(join(handoff,"package-set-receipt.json"),"original");
		const libs=["libcallables.so","libcallables_wasmtime.so","libcomponent_1.so","liblean_bridge_native.so","libleanshared.so","libwasmtime.so"];
		const cc=(args,input)=>execFileSync("/usr/bin/cc",args,{input,encoding: "utf8",cwd: root,timeout: 10000});
		cc(["-shared","-fPIC","-x","c","-","-o",join(lib,libs[0])],"int marker(void){return 42;}\n");
		for(const p of libs.slice(1)) await copyFile(join(lib,libs[0]),join(lib,p));
		const b=await readFile(join(lib,libs[0])),files=Object.fromEntries(libs.map(p=>["lib/"+p,{bytes: b.length,sha256: sha256(b)}]));
		await writeFile(join(installed,"lean-bridge-package.json"),canonicalJson({files}));
		const source='#include <stdio.h>\nint main(void){puts("callable-wit-ok:123");return 0;}\n';
		await writeFile(join(root,"consumer.c"),source);
		cc(["consumer.c","-L"+lib,"-Wl,--no-as-needed",...libs.map(p=>"-l:"+p),"-Wl,-rpath,$ORIGIN/"+name+"/lib","-o","consumer"]);
		const opts={profile: "wit-wasi",consumer: scratch,handoff,packages: [{name: "callables",version: "1.0.0",target: "wit-wasi",artifacts: [{sha256: sha256("fixture")}]}]};
		await observeWitCaller(opts,{command: join(root,"consumer"),checks: 123,offlineInstall: true,compilerFreePath: true,consumerSha256: sha256(source)},folder);
		const r=JSON.parse(await readFile(join(dir,"relocation.json")));assert.equal(r.runs.length,2);assert.deepEqual(r.runs[0],r.runs[1]);
		assert.deepEqual(r.runs[0].result,{checks: 123});assert.deepEqual(Object.keys(r.runs[0].libraries).sort(),Object.keys(files).sort());
		const lines=libs.map(p=>"  99: calling init: "+join(lib,p));
		await assert.rejects(witLoadedFiles(lines.slice(1).join("\n"),installed,files));
		await copyFile(join(lib,libs[0]),join(scratch,libs[0]));
		await assert.rejects(witLoadedFiles([...lines,"  99: calling init: "+join(scratch,libs[0])].join("\n"),installed,files));
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});

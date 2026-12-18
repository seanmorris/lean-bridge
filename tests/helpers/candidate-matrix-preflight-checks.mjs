/** @file The exact-archive check is a decision, not a successful report-generation exit. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {inventoryPreflight,matrixPreflight} from "../../scripts/lib/candidate-matrix-preflight.mjs";
import {inventoryImpact,producerRepointCheck} from "../../scripts/lib/candidate-inventory-impact.mjs";
import {checkRecordFiles} from "../../scripts/lib/candidate-inventory-record-files.mjs";
import {relocationWorklist} from "../../scripts/lib/candidate-relocation-worklist.mjs";
import {oracleDeploymentVerdict} from "../../scripts/lib/candidate-oracle-deployment-verdict.mjs";
import {witSdkVerdict} from "../../scripts/lib/candidate-wit-sdk-verdict.mjs";
import {nativeDialsVerdict} from "../../scripts/lib/candidate-native-dials-verdict.mjs";
import "./candidate-callback-sdk-move-checks.mjs";

const cli=fileURLToPath(new URL("../../scripts/candidate-release-gaps.mjs",import.meta.url));
const check=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding: "utf8",maxBuffer: 4<<20});

test("native iterator acceptance distinguishes build, install and unchanged relocation on every route",()=>{
	const r=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/native-dials-deployment.json",import.meta.url)));
	const verdict=x=>nativeDialsVerdict(x.builds,x.runs);
	assert.deepEqual(verdict(r),{status: "blocked",failures: r.failures});assert.equal(r.failures.length,12);
	for(const mutate of [
		x=>{delete x.runs.cpp.second;}
		, x=>{for(const run of Object.values(x.runs.c))run.reviewed.receipt=run.ordinary.receipt;}
		, x=>{for(const run of Object.values(x.runs.cpp))run.ordinary.buildTree.finalizer="";}
		, x=>{for(const run of Object.values(x.runs.c))run.reviewed.relocated.config.missing="unrelated.so";}
		, x=>{for(const run of Object.values(x.runs.cpp))run.ordinary.unchangedExecutables=false;}
	]) {
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>verdict(bad));
	}
	// Synthetic success exercises the successor path, never credited as an execution.
	const good=structuredClone(r);
	for(const build of Object.values(good.runs))for(const pass of Object.values(build))for(const run of Object.values(pass))
	{
		for(const via of ["pkg","config"])for(const stage of ["installed","relocated"])
			run[stage][via]={...run.buildTree,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]};
	}
	assert.deepEqual(verdict(good),{status: "passed",failures: []});
	assert.throws(()=>nativeDialsVerdict(good.builds,good.runs,true));
	for(const build of Object.values(good.runs))for(const pass of Object.values(build))for(const row of Object.values(pass))row.occupied=structuredClone(row.relocated);
	assert.equal(nativeDialsVerdict(good.builds,good.runs,true).status,"passed");
	for(const pass of Object.values(good.runs.cpp))pass.reviewed.occupied.config.selected["lib/liblbc_dials.so"]="0".repeat(64);
	assert.throws(()=>nativeDialsVerdict(good.builds,good.runs,true));
	for(const pass of Object.values(good.runs.c))for(const stage of ["installed","relocated"])
		pass.ordinary[stage].pkg.search=[{tag: "RUNPATH",paths: ["/old/sdk/lib","$ORIGIN/../lib"]}];
	assert.deepEqual(verdict(good).failures,[{target: "c",route: "ordinary",via: "pkg",stage: "relocated",reason: "nonportable-search"}]);
});

test("a correct WIT answer from the wrong route cannot qualify; verifier-only controls never upgrade the verdict",()=>{
	const load=name=>JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url)));
	const replay=load("wit-sdk-default-moves"),sources=Object.fromEntries(Object.keys(replay.suites).map(id=>[id,load(id)]));
	const summary=witSdkVerdict(replay,sources);assert.equal(summary.status,"blocked");assert.equal(summary.contributesInstalledRows,0);
	assert.equal(summary.wrongSdk.length,8);assert.equal(summary.failed.length,16);assert.deepEqual(summary.controlFailures,[]);
	const invalid=structuredClone(replay),trials=invalid.suites["native-wit-callables"].trials;
	trials[0].reoccupied.stock.outcome="matched";assert.throws(()=>witSdkVerdict(invalid,sources));
	trials[0].reoccupied.stock.selectedRoute=trials[0].route;assert.throws(()=>witSdkVerdict(invalid,sources));
	trials[0]=trials[1];assert.throws(()=>witSdkVerdict(invalid,sources));
	const synthetic=structuredClone(replay);
	for(const s of Object.values(synthetic.suites))for(const t of s.trials)for(const stage of ["relocated","reoccupied"])
		t[stage].stock=structuredClone(t[stage].control);
	const corrected=witSdkVerdict(synthetic,sources);assert.equal(corrected.status,"passed");assert.equal(corrected.contributesInstalledRows,0);
});

test("native-oracle deployment needs both libraries on both routes; a package or behavioral substitution is not a pass",()=>{
	const load=name=>JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url)));
	const source=load("native-oracle-corpus"),observed=load("native-oracle-deployment");
	for(const corrupt of [
		r=>{r.trials[0]=r.trials[1];}
		, r=>{r.trials[0].archive=r.trials[1].archive;}
		, r=>{r.trials[0].unchangedExecutables=false;}
		, r=>{r.trials[0].installed.pkgConfig.observation="0".repeat(64);}
		, r=>{r.trials[0].control.outcome="missing-packaged-library";}
	]) {
		const invalid=structuredClone(observed);corrupt(invalid);
		assert.throws(()=>oracleDeploymentVerdict(source,invalid));
	}
	const repaired=structuredClone(observed);
	for(const t of repaired.trials)for(const s of [t.installed,t.relocated])for(const k of Object.keys(s))s[k]=t.control;
	assert.equal(oracleDeploymentVerdict(source,repaired).status,"passed"); // Synthetic verdict only, not installed evidence.
});

test("relocation leads retain mandatory companion receipts and never count overlapping alternatives twice",()=>{
	const pair={evidence: "main",alsoEvidence: "peer"},single={evidence: "other"};
	const row=(id,profile,path,candidateSlices)=>({id,profile,path,candidateSlices});
	const rows=[row("a","c","ordinary",[pair,pair]),row("b","cpp","ordinary",[pair,single]),row("c","c","reviewed",[single]),row("d","c","ordinary",[])];
	const gate={candidate: "v",cells: {missingDefaultRelocationWitness: ["a","b"],unreviewedSystemWitness: ["c"]}};
	const audit={candidate: "v",defaultWitnessById: {d: "qualified"},groups: {main: {kind: "relinked"}}};
	const summary=relocationWorklist(rows,gate,audit);
	assert.equal(summary.openPositions,3);assert.equal(summary.positionsWithAlternatives,1);
	assert.equal(summary.receiptBundles,2);assert.equal(summary.mandatoryBundles,2);assert.equal(summary.coveredByMandatoryBundles,3);
	assert.deepEqual(summary.byHostRoute,{"c/ordinary": 1,"cpp/ordinary": 1,"c/reviewed": 1});
	const detail=relocationWorklist(rows,gate,audit,"main");assert.deepEqual(detail.entry.receipts,["main","peer"]);
	assert.equal(detail.entry.sole,1);assert.equal(detail.entry.positions,2);assert.deepEqual(detail.entry.sourceReview,audit.groups.main);
	assert.deepEqual(detail.rows[1],{id: "b",assigned: true,options: ["main+peer","other"]});
	assert.equal(relocationWorklist(rows,gate,audit,"other").entry.assigned,1);
	assert.throws(()=>relocationWorklist(rows.slice(1),gate,audit));assert.throws(()=>relocationWorklist([...rows,rows[0]],gate,audit));
	assert.throws(()=>relocationWorklist(rows,gate,{...audit,defaultWitnessById: {a: "qualified"}}));
	assert.throws(()=>relocationWorklist(rows,gate,audit,"peer"));
});

test("historical installed events, alternate evidence, and current acceptance are distinct sets",()=>{
	const rev="1".repeat(40),other="2".repeat(40),candidate="3".repeat(40),want="a".repeat(64),later="b".repeat(64),path="src/demo.c";
	const records=[["old",rev],["new",other],["generation-only",other]].map(([id,revision])=>({id,revision,kind: "installed",files: [{path,sha256: want}]}));
	const observations=[
		{id: "one",stages: {installedExecution: {state: "passed",evidence: ["old","new","unaffected"]}}}
		, {id: "two",stages: {generation: {state: "passed",evidence: ["generation-only"]},installedExecution: {state: "unreviewed",evidence: []}}}
		, {id: "three",stages: {installedExecution: {state: "passed",evidence: ["old"]}}}
	];
	const doc={evidence: records,observations};
	const citations=[
		{ref: rev+":"+path,actual: want,producer: "match",records: ["old"]}
		, {ref: other+":"+path,actual: later,producer: "mismatch",records: ["new","generation-only"]}
	];
	const drift={candidate,mismatches: [{paths: [path],expected: want,actual: later,citations}]};
	const rows=doc.observations.map(o=>({id: o.id,observation: o.id,requirement: "required",profile: "c",historicalEvidence: o.stages.installedExecution.evidence,installedState: o.stages.installedExecution.state,candidateSlices: o.id==="three"?[]:[{evidence: "installed-now",alsoEvidence: "companion"}]}));
	const verdict={candidate,required: 3,unresolved: 1,cells: {missingInstalledReceipt: ["three"],compilerRefusal: [],missingDefaultRelocationWitness: [],unreviewedSystemWitness: []}};
	const summary=inventoryImpact(doc,drift,rows,verdict);
	assert.deepEqual([summary.multipleProducerVersions,summary.affectedRecords,summary.recordsWithoutHistoricalInstalledPass,summary.uniqueHistoricalInstalledPositions],[1,3,1,2]);
	assert.equal(summary.alsoHasOtherHistoricalRecord.noOpenCellReason,1);assert.equal(summary.onlyAffectedHistoricalRecords.missingInstalledReceipt,1);
	assert.deepEqual(summary.recordsWhoseChangedFilesMatchAtProducer,["old"]);
	const detail=inventoryImpact(doc,drift,rows,verdict,"old").record;
	assert.deepEqual(detail.installedClaims.map(r=>[r.id,r.currentStatus,r.currentReceipts]),[["one","noOpenCellReason",["companion","installed-now"]],["three","missingInstalledReceipt",[]]]);
	assert.throws(()=>inventoryImpact(doc,drift,rows,verdict,"unaffected"));
	for(const change of [
		x=>{x.mismatches[0].citations[0].records=[];}
		, x=>{x.mismatches[0].citations[1].ref=rev+":"+path;}
		, x=>{x.mismatches[0].citations[1].records.push("unknown");}
		, x=>{x.mismatches[0].citations[1].producer="match";}
	]){
		const changed=structuredClone(drift);change(changed);assert.throws(()=>inventoryImpact(doc,changed,rows,verdict));
	}
	assert.throws(()=>inventoryImpact(doc,drift,rows.slice(1),verdict));assert.throws(()=>inventoryImpact(doc,drift,[rows[0],rows[0],rows[2]],verdict));
});

test("one matching drifted source does not authenticate a whole producer record; over-budget reads never fetch contents",()=>{
	const candidate="226b7fe8db2bfef130b0587bcfabd9b218e1f759",revision="9743855bacf6bcf98652240d6f419fcc0a0113cc";
	const drift=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/inventory-live-drift.json",import.meta.url)));
	const v=drift.mismatches.find(x=>x.paths.includes("src/release/component-runtime.mjs"));
	const files=[
		{path: "src/release/component-runtime.mjs",sha256: v.expected}
		, {path: "docs/evidence/npm-scalar-fin-rejection-20261007.md",sha256: "cb3d91f3db93f255488e3a50981e48d23a4b558a9986c923676144a1f8994850"}
	];
	const r={id: "probe",revision,files};
	const cmds=[],git=(args,input)=>{cmds.push(args[1]);return execFileSync("git",args,{input,cwd: fileURLToPath(new URL("../../",import.meta.url))});};
	assert.equal(checkRecordFiles(r,candidate,git,0).status,"not-read-budget");assert.ok(!cmds.includes("--batch"));
	const a=checkRecordFiles(r,candidate,git);assert.equal(a.status,"compared");assert.equal(a.uniqueBlobs,3);
	assert.deepEqual(a.files.map(f=>[f.atCandidate.status,f.atProducer.status]),[["different","match"],["match","absent"]]);
	const impact={candidate,affectedRecords: 2,recordsWhoseChangedFilesMatchAtProducer: ["probe"]},summary=producerRepointCheck(impact,{evidence: [r]},git);
	assert.deepEqual([summary.contradicted,summary.allPinsMatch,summary.unverified],[2,0,0]);
	assert.throws(()=>checkRecordFiles(r,candidate,(args,input)=>{
		const data=git(args,input);if(args[1]==="--batch")data[data.indexOf(10)+1]^=1;return data;
	}));
	assert.throws(()=>checkRecordFiles({...r,files: [r.files[0],r.files[0]]},candidate,git));
});

test("inventory CLI diagnoses immutable producer files without granting candidate credit",()=>{
	const result=check("--inventory-impact");assert.equal(result.status,0,result.stderr);
	const report=JSON.parse(result.stdout),whole=report.wholeRecordAtProducer;
	assert.equal(report.scope,"historical-citation-impact-no-credit");assert.ok(report.candidateUnresolved>0);
	assert.equal(report.affectedRecords,318);assert.equal(whole.contradicted,report.affectedRecords);
	assert.equal(whole.allPinsMatch+whole.unverified,0);assert.equal(whole.ruledOutFromChangedFiles,317);
	const id="npm-scalar-fin-rejection-installed",detail=check("--inventory-impact",id,"--verify-files");
	assert.equal(detail.status,0,detail.stderr);const {record,fileComparison}=JSON.parse(detail.stdout);
	assert.equal(record.id,id);assert.equal(fileComparison.paths,11);
	assert.deepEqual(fileComparison.atProducer,{match: 1,different: 9,absent: 1});
	assert.equal(check("--candidate","95fcc027","--inventory-impact").status,1);
	assert.equal(check("--inventory-impact",id,"--unknown").status,1);
});

test("matrix preflight returns a blocked status with disjoint row IDs, independent of published execution counts",()=>{
	const result=check("--check");assert.equal(result.signal,null);assert.equal(result.status,2,result.stderr);
	const v=JSON.parse(result.stdout),all=Object.values(v.cells).flat();
	assert.equal(v.status,"blocked");assert.equal(v.required,6732);assert.equal(Object.keys(v.profiles).length,17);
	assert.equal(all.length,new Set(all).size);assert.equal(all.length,v.unresolved);
	assert.equal(v.required-v.withInstalledReceipt,v.cells.compilerRefusal.length+v.cells.missingInstalledReceipt.length);
	assert.ok(v.cells.compilerRefusal.every(id=>id.includes("/proof/")&&id.endsWith("/result")));
	assert.ok(v.cells.missingDefaultRelocationWitness.length>0);
	assert.ok(v.cells.missingDefaultRelocationWitness.every(id=>/^(?:c|cpp|wit-wasi)\//u.test(id)));
	assert.ok(v.defaultDeployment.failedDefaultLaunches.every(r=>r.isDefault&&r.first===0&&r.moved===127));
	assert.equal(v.localCMakeInstall.failedInstallTreeCases.length,10);
	assert.equal(v.localCMakeInstall.failedInstallTreeCases.filter(r=>r.installed===127).length,4);
	const native=v.localNativeOracleDeployment;
	assert.equal(native.status,"blocked");assert.equal(native.sdks,8);
	assert.deepEqual(native.passed,{buildTree: 8,pkgInstalled: 8,cmakeInstalled: 0,pkgMoved: 0,cmakeMoved: 0});
	assert.equal(native.failed.length,24);assert.equal(native.contributesInstalledRows,0);
	assert.equal(v.localSynchronousIterator.status,"blocked");assert.equal(v.localSynchronousIterator.contributesInstalledRows,0);
	const cursors=v.localNativeSynchronousIterators;
	const callbacks=v.localNativeCallbackDeployment;
	assert.deepEqual([callbacks.status,callbacks.packages,callbacks.failed.length,callbacks.distinctPositions,callbacks.contributesInstalledRows],["blocked",8,24,260,0]);
	const fin=v.localPerlFinReplies;
	assert.deepEqual([fin.status,fin.installs,fin.failures.length,fin.contributesInstalledRows],["blocked",32,32,0]);
	for(const id of fin.affectedPositions)assert.ok(v.cells.missingInstalledReceipt.includes(id));
	assert.equal(cursors.status,"blocked");assert.equal(cursors.contributesInstalledRows,0);
	assert.equal(cursors.failures.length,12);assert.equal(cursors.affectedPositions.length,4);
	assert.ok(cursors.affectedPositions.every(id=>v.cells.missingInstalledReceipt.includes(id)));
	assert.deepEqual(v.localSynchronousIterator.blocked.map(b=>b.route),["ordinary","reviewed"]);
	assert.equal(v.localPhpWasmIterators.installedRuns,64);assert.equal(v.localPhpWasmIterators.status,"blocked");
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		assert.ok(v.cells.missingInstalledReceipt.includes("php-wasm/iterator/"+path+"/signature"));
		assert.deepEqual(v.localPhpWasmIterators.changed[path],["component","extension","packageSet"]);
	}
	for(const path of ["ordinary-source","reviewed-ir"])assert.ok(v.cells.missingInstalledReceipt.includes("wit-wasi/iterator/"+path+"/signature"));
	assert.equal(v.inventory.allEvidenceBytesVerified,false);assert.ok(v.inventory.mismatchedPaths.length>0);
	assert.equal(check("--check","node-typescript").status,1);
	assert.equal(check("--candidate","95fcc027","--check").status,1);
});

test("a complete row set cannot mask missing provenance or a failed launch; filtered and relabeled rows are errors",()=>{
	const names=["c","cpp","wit-wasi"],doc={
		profiles: names.map(id=>({id}))
		, shapes: [{id: "uint32",family: "primitive"}]
		, families: {primitive: {positions: ["parameter"]}}
		, paths: ["ordinary-source"]
		, baseline: {exclusions: []}
	};
	const rows=names.map(profile=>({
		id: profile+"/uint32/ordinary-source/parameter"
		, profile,shape: "uint32",family: "primitive"
		, path: "ordinary-source"
		, position: "parameter"
		, requirement: "required"
		, candidateSlices: [{evidence: "trial"}]
	}));
	const profile={observed: 1,onlyReviewedNonqualifyingWitnesses: 0,hasUnreviewedWitness: 0};
	const results=[{isDefault: true,first: 0,moved: 0}];
	const audit={
		candidate: "example",groups: {trial: {kind: "relocated-shipped-launcher"}}
		, defaultWitnessById: Object.fromEntries(rows.map(r=>[r.id,"trial"]))
		, profiles: Object.fromEntries(names.map(n=>[n,profile]))
		, defaultDeployment: {status: "passed",results}
		, installTree: {status: "passed",results: [{built: 0,installed: 0,moved: 0}]}
		, cursorInvestigation: {observed: []}
		, dials: {status: "passed",blocked: []}
		, nativeDials: {status: "passed",failures: []}
		, nativeCallbacks: {status: "passed",failed: []}
		, oracle: {status: "passed",failed: []}
		, witSdk: {status: "passed",failed: []}
	};
	const inventory={missingTargets: [],mismatchedPaths: [],allEvidenceBytesVerified: true};
	assert.equal(matrixPreflight(doc,rows,audit,inventory).status,"passed");
	const callbackFailure=matrixPreflight(doc,rows,{...audit,nativeCallbacks: {status: "passed",failed: ["missing packaged library"]}},inventory);
	assert.equal(callbackFailure.status,"blocked");assert.equal(callbackFailure.unresolved,0);
	const lostReply=matrixPreflight(doc,rows,audit,inventory,null,{status: "passed",failures: ["continuation-ran"]});
	assert.equal(lostReply.status,"blocked");assert.equal(lostReply.unresolved,0);
	const startup=matrixPreflight(doc,rows,{...audit,nativeDials: {status: "passed",failures: ["failed installed executable"]}},inventory);
	assert.equal(startup.status,"blocked");assert.equal(startup.unresolved,0);
	const oracleFailure=matrixPreflight(doc,rows,{...audit,oracle: {status: "passed",failed: ["moved"]}},inventory);
	assert.equal(oracleFailure.status,"blocked");assert.equal(oracleFailure.unresolved,0);
	const staleSdk=matrixPreflight(doc,rows,{...audit,witSdk: {status: "passed",failed: ["wrong SDK"]}},inventory);
	assert.equal(staleSdk.status,"blocked");assert.equal(staleSdk.unresolved,0);
	for(const status of ["blocked","passed-local-check"])
	{
		const v=matrixPreflight(doc,rows,audit,inventory,{status,changed: {"reviewed-ir": ["component"]}});
		assert.equal(v.status,"blocked");assert.equal(v.unresolved,0);
	}
	for(const status of ["blocked","passed"])
	{
		const failing=structuredClone(audit);failing.dials={status,blocked: [{route: "reviewed",reason: "loader"}]};
		const result=matrixPreflight(doc,rows,failing,inventory);assert.equal(result.status,"blocked");assert.equal(result.unresolved,0);
	}
	for(const stage of ["installed","moved"])
	{
		const failing=structuredClone(audit);failing.installTree.results[0][stage]=127;
		const v=matrixPreflight(doc,rows,failing,inventory);
		assert.equal(v.status,"blocked");assert.equal(v.unresolved,0);
	}
	// An otherwise qualified group cannot lend a passing deployment to an unlisted position.
	const missing=structuredClone(audit);
	delete missing.defaultWitnessById[rows[0].id];
	missing.profiles[names[0]]={...profile,onlyReviewedNonqualifyingWitnesses: 1};
	const partial=matrixPreflight(doc,rows,missing,inventory);
	assert.equal(partial.status,"blocked");assert.deepEqual(partial.cells.missingDefaultRelocationWitness,[rows[0].id]);
	for(const fact of [{missingTargets: ["cpp"]},{mismatchedPaths: ["path"]},{allEvidenceBytesVerified: false}])
		assert.equal(matrixPreflight(doc,rows,audit,{...inventory,...fact}).status,"blocked");
	audit.defaultDeployment.results[0].moved=127;
	const failed=matrixPreflight(doc,rows,audit,inventory);assert.equal(failed.status,"blocked");assert.equal(failed.unresolved,0);
	assert.throws(()=>matrixPreflight(doc,rows.slice(1),audit,inventory),/Incomplete profile/u);
	assert.throws(()=>matrixPreflight(doc,[...rows,rows[0]],audit,inventory));
	assert.throws(()=>matrixPreflight(doc,[{...rows[0],requirement: "reviewed-exclusion"},...rows.slice(1)],audit,inventory));
});

test("an edited diagnosis cannot clear the frozen inventory check",()=>{
	const b=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/inventory-live-drift.json",import.meta.url));
	const r=JSON.parse(b);r.mismatches=[];r.allEvidenceBytesVerified=true;
	assert.throws(()=>inventoryPreflight(Buffer.from(JSON.stringify(r)),r.candidate),/Inventory diagnosis/u);
	assert.throws(()=>inventoryPreflight(b,"wrong-candidate"));
});

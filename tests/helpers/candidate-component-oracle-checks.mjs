/** @file Verify the new host-pair acceptance against authentic prior Lean answers, not invented test results. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { access,mkdtemp,readFile,rm,writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { componentOracleAgreement,nativeOracleAnswers } from "../../scripts/lib/candidate-component-oracle.mjs";
import { componentOracleTargets,oracleProfiles,oracleRoutes } from "../../scripts/lib/candidate-oracle-handoff.mjs";
import { checkComponentOracleOrigin,componentOracleVerifier as verifier } from "../../scripts/lib/candidate-component-oracle-upload.mjs";
import { withBoundedCandidateArchive } from "../../scripts/lib/candidate-bounded-archive.mjs";
import { addComponentOracleCells,oracleSelectionExpectations } from "../../scripts/lib/candidate-component-oracle-cells.mjs";
import { corpusLibraries } from "../fixtures/type-corpus/cases.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),bytes=k=>readFileSync(new URL(k+".json",dir));
const original=bytes("native-oracle-corpus"),base=JSON.parse(original),cross=JSON.parse(bytes("oracle-answers"));

test("the two reusable baseline answers are bound to the accepted four-host release upload on both routes",()=>{
	assert.deepEqual(oracleProfiles,["c","cpp","python","ruby"]);
	assert.equal(cross.candidate,corpusCandidate); assert.equal(cross.receipt,sha256(original));
	assert.equal(cross.receipt,JSON.parse(bytes("ledger")).nativeOracle.sha256); assert.equal(cross.upload,base.hosted.artifact.id);
	assert.deepEqual(Object.keys(cross.answers),["shop","telemetry"]); assert.equal(Object.keys(cross.inputs).length,4);
	for(const r of base.accepted)
	{
		const answer=cross.answers[r.library];
		assert.equal(Object.keys(answer).length,47); assert.equal(sha256(canonicalJson(answer)),r.oracle);
		assert.equal(r.oracle,nativeOracleAnswers[r.library]); assert.equal(cross.inputs[r.library+"/"+r.route],r.runs);
	}
});

test("a successful sibling never establishes the failed selection's upload identity",()=>{
	const repo={full_name: "seanmorris/lean-bridge"},id=123,sha=verifier,lib="shop",route="reviewed-ir";
	const run={id,head_sha: sha,repository: repo,head_repository: repo,event: "create",head_branch: "ci/vo1224-component-oracle/"+sha,path: ".github/workflows/candidate-component-oracle.yml",run_attempt: 1,status: "completed",conclusion: "failure"};
	const names=["Check out the immutable PR candidate separately","Install Lean, Composer and the pinned Wasmtime tools","Retain shop-reviewed-ir originals","Build and run all four independent oracle selections"];
	const job={run_id: id,run_attempt: 1,head_sha: sha,name: "Installed Composer and WIT packages against the common Lean oracle",labels: ["ubuntu-24.04"],status: "completed",conclusion: "failure",started_at: "2026-12-08T10:00:00Z",completed_at: "2026-12-08T10:30:00Z",steps: names.map((name,i)=>({name,conclusion: i===3 ? "failure" : "success"}))};
	const a={id: 2,workflow_run: {id,head_sha: sha},expired: false,digest: "sha256:"+sha256("test"),name: "candidate-component-oracle-shop-reviewed-ir-"+corpusCandidate+"-"+sha,created_at: "2026-12-08T10:29:00Z"};
	const check=(r,j,art)=>checkComponentOracleOrigin(lib,route,r,j,art);
	check(run,job,a);
	assert.throws(()=>check(run,job,{...a,name: a.name.replace("reviewed-ir","ordinary-source")}));
	assert.throws(()=>check({...run,run_attempt: 2},job,a));
	assert.throws(()=>check(run,{...job,steps: job.steps.filter(s=>s.name!==names[2])},a));
	assert.throws(()=>check(run,job,{...a,created_at: "2026-12-08T11:00:00Z"}));
});

test("bounded replay checks the original ZIP digest, cleans extraction, and preserves the retained copy on error",async()=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-retained-zip-control-")); const zip=join(dir,"original.zip");
	try
	{
		await writeFile(join(dir,"input.json"),"{}"); execFileSync("zip",["-q",zip,"input.json"],{cwd: dir});
		const bytes=await readFile(zip),a={size_in_bytes: bytes.length,digest: "sha256:"+sha256(bytes)}; let used;
		await assert.rejects(withBoundedCandidateArchive(a,zip,1,async root=>{
			used=root; assert.equal(await readFile(join(root,"input.json"),"utf8"),"{}"); throw Error("verification negative control");
		}),/verification negative control/u);
		assert.ok(used); await assert.rejects(access(used),{code: "ENOENT"}); assert.deepEqual(await readFile(zip),bytes);
		await assert.rejects(withBoundedCandidateArchive({...a,digest: "sha256:"+sha256("wrong")},zip,1,()=>assert.fail()),assert.AssertionError);
	}
	finally
	{ await rm(dir,{recursive: true,force: true}); }
});

test("component oracle rejects changed answers, different builds, runtime or source, and a missing installed host",()=>{
	const hash=sha256("test control"); assert.deepEqual(componentOracleTargets,["php-native","wit-wasi"]);
	for(const [id,oracle] of Object.entries(cross.answers)) for(const route of oracleRoutes)
	{
		const archives=componentOracleTargets.map(target=>({target,runtime: hash,archive: {path: target,sha256: sha256(target)}}));
		const copy={archives,bindingIr: hash,source: hash,model: hash,receipt: hash};
		const runs=archives.map(({target,archive})=>({
			library: id,path: route,profile: target,archive: {...archive,target}
			, reviewed: route==="reviewed-ir"
			, independentBuilds: 2
			, archiveSha256: archive.sha256
			, bindingIrSha256: hash
			, sourceTreeSha256: hash
			, declarationEvidence: {modelSha256: hash}
			, receiptSha256: hash,runtimeIdentity: hash,observation: {profile: target}
			, isolation: {sourcesRemovedBeforeInstall: true,compilerPathDisabled: true,offlineInstall: true}
			, oracle,oracleEvidence: {resultSha256: nativeOracleAnswers[id]}
		}));
		const check=(rows,copies=[copy,copy])=>componentOracleAgreement(id,route,copies,rows);
		check(runs); assert.throws(()=>check(runs.slice(0,1)));
		assert.throws(()=>check(runs,[copy,{...copy,model: sha256("different")}]));
		for(const changes of [{oracle: {}},{runtimeIdentity: "foreign"},{sourceTreeSha256: "other"},{archiveSha256: "other"},{isolation: {}}])
			assert.throws(()=>check([runs[0],{...runs[1],...changes}]));
	}
});

test("ledger requires observations from both libraries per route and rejects missing negatives before granting anything",()=>{
	const docs={},pins={},hash=sha256("control"); let serial=1;
	const add=(m,subset)=>addComponentOracleCells(m,{candidate: corpusCandidate,componentOracle: subset},k=>docs[k]);
	for(const route of oracleRoutes) for(const l of corpusLibraries)
	{
		const key=l.id+"-"+route,upload=++serial,digest="sha256:"+hash;
		const copy={model: hash,receipt: hash,bindingIr: hash,source: hash,archives: componentOracleTargets.map(target=>({target,runtime: hash,archive: {bytes: 1,sha256: hash}}))};
		const raw=canonicalJson({
			candidate: corpusCandidate,verifier,scope: "installed-component-oracle"
			, lib: l.id,route,oracle: nativeOracleAnswers[l.id],copy
			, hostFacts: Object.fromEntries(componentOracleTargets.map(p=>[p,{inner: hash,installed: hash,results: hash,version: p==="php-native" ? "8.3.1" : "42.0.1"}]))
			, observations: oracleSelectionExpectations(l).rows
			, comparison: hash
			, runs: hash
			, hosted: {run: 123,job: 456,attempt: 1,upload,digest,log: hash,conclusion: "success"}
		});
		docs["component-oracle-"+key]=raw; pins[key]={run: 123,job: 456,upload,digest,sha256: sha256(raw),voComment: 1};
	}
	const empty=new Map(); assert.equal(add(empty,{"shop-ordinary-source": pins["shop-ordinary-source"]}),0); assert.equal(empty.size,0);
	const both=new Map(); assert.equal(add(both,pins),164); assert.equal(both.has("php-wasm/uint32/ordinary-source/result"),false);
	assert.ok(both.has("wit-wasi/nat/reviewed-ir/field")); const key="telemetry-reviewed-ir",name="component-oracle-"+key;
	const bad=JSON.parse(docs[name]); bad.observations=bad.observations.filter(([, ,status])=>status!=="rejected-as-expected");
	docs[name]=canonicalJson(bad); assert.throws(()=>add(empty,{...pins,[key]: {...pins[key],sha256: sha256(docs[name])}})); assert.equal(empty.size,0);
});

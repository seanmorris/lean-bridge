/** @file Controls for native PHP evidence; these historical inputs grant no release credit. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { phpCorpusFacts,phpSuites } from "../../scripts/lib/candidate-php-corpus.mjs";
import { phpPositionFacts } from "../../scripts/lib/candidate-php-positions.mjs";
import { checkPhpOrigin,phpOrigin } from "../../scripts/lib/candidate-php-origin.mjs";
import { addPhpCorpusCells } from "../../scripts/lib/candidate-php-cells.mjs";
import { addComponentOracleCells } from "../../scripts/lib/candidate-component-oracle-cells.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { phpCallableSignatures } from "./php-callable-fixture.mjs";
import { compoundReviewedIr } from "./compound-source-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url));
const evidence=k=>JSON.parse(readFileSync(join(root,"docs/evidence",k+".json")));
const legacy=evidence("php-structured-callables-20260925"),source=readFileSync(join(root,"tests/fixtures/structured-callable-consumers/php.php"),"utf8");
const inspect=(suite,row)=>phpCorpusFacts(suite,row,(row.installation??row).php.packageReceipt,source);
const suites=[
	["php-callables","callable",()=>callableReviewedIr(phpCallableSignatures),"same($argument, $expected);"]
	, ["php-compounds","compound",compoundReviewedIr,"same($output, new Packet("]
	, ["php-structured-callables","structured-callable",structuredCallableReviewedIr,"independent($argument, $value);"]
];

test("shape coverage requires both executed comparisons and the corresponding installed declaration",()=>{
	for(const [suite,type,makeIr,comparison] of suites)
	{
		const src=readFileSync(join(root,"tests/fixtures",type+"-consumers/php.php"),"utf8"),ir=makeIr();
		const facts=phpPositionFacts(suite,ir,src); assert.ok(facts.scope.length>0);
		assert.throws(()=>phpPositionFacts(suite,ir,src.replaceAll(comparison,"noComparison")));
		assert.throws(()=>phpPositionFacts(suite,{...ir,declarations: []},src));
		if(suite==="php-structured-callables") assert.deepEqual(facts.scope.at(-1).positions,["parameter","result"]);
	}
});

test("the original job, tag and suite-specific upload are required even on a partially failed run",()=>{
	const {verifier,run: id,job: jobId}=phpOrigin,repo={full_name: "seanmorris/lean-bridge"},suite="php-callables";
	const run={id,head_sha: verifier,path: ".github/workflows/candidate-php-corpus.yml",event: "create",head_branch: "ci/vo1224-php-corpus/"+verifier,repository: repo,head_repository: repo,status: "completed",run_attempt: 1,conclusion: "failure"};
	const names=["Check out the immutable candidate","Install pinned Lean and downstream PHP tools","Retain "+suite+" originals","Build and execute the three original PHP suites twice"];
	const job={id: jobId,run_id: id,head_sha: verifier,run_attempt: 1,name: "Installed native PHP callbacks and compound values",labels: ["ubuntu-24.04"],status: "completed",conclusion: "failure",started_at: "2026-12-08T11:00Z",completed_at: "2026-12-08T11:30Z",steps: names.map((name,i)=>({name,conclusion: i===3 ? "failure" : "success"}))};
	const a={id: 1,workflow_run: {id,head_sha: verifier},name: "candidate-"+suite+"-"+corpusCandidate+"-"+verifier,expired: false,digest: "sha256:"+sha256("fixture"),size_in_bytes: 4,created_at: "2026-12-08T11:15Z"};
	checkPhpOrigin(suite,run,job,a);
	assert.throws(()=>checkPhpOrigin("php-compounds",run,job,a)); assert.throws(()=>checkPhpOrigin(suite,run,job,{...a,expired: true}));
	assert.throws(()=>checkPhpOrigin(suite,{...run,head_branch: "master"},job,a)); assert.throws(()=>checkPhpOrigin(suite,run,{...job,run_attempt: 2},a));
});

test("partial pins add only their public PHP slots; overlapping oracle results keep their original receipt",()=>{
	const read=k=>readFileSync(join(root,"docs/evidence/candidate-226b7fe8",k+".json")),ledger=JSON.parse(read("ledger"));
	const original=new Map(); addComponentOracleCells(original,ledger,read);
	const hash=sha256("control"),receipts={},pins={};
	for(const [i,[suite,type,makeIr]] of suites.entries())
	{
		const src=readFileSync(join(root,"tests/fixtures",type+"-consumers/php.php"),"utf8");
		const rows=["ordinary-source","reviewed-ir"].map(path=>{
			const sources=Object.fromEntries(["weak","strict"].map(mode=>[mode,sha256(src.replace("declare(strict_types=0);","declare(strict_types="+(mode==="weak" ? 0 : 1)+");").replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(path==="reviewed-ir" ? "value" : "arg")+"';"))]));
			return {path,archive: {sha256: sha256(suite+path)},receipt: hash,model: hash,bindingIr: hash,runtime: hash,sourceTree: hash,facts: {inner: hash,request: hash,host: hash,tool: hash,faults: hash,sources,counts: {weak: 60000,strict: 60000}}};
		});
		const pass={tap: hash,report: hash},hosted={upload: i+1,digest: "sha256:"+hash,attempt: 1,conclusion: "failure",bytes: 4};
		const r={schemaVersion: 1,scope: "installed-native-php-corpus",candidate: corpusCandidate,...phpOrigin,suite,originals: {first: pass,second: pass},rows,positions: phpPositionFacts(suite,makeIr(),src),test: sha256(readFileSync(join(root,"tests",suite+".test.mjs"))),source: sha256(src),comparison: hash,log: hash,hosted};
		const raw=canonicalJson(r);receipts["native-"+suite]=raw;pins[suite]={sha256: sha256(raw),upload: i+1,digest: hosted.digest,voComment: 1};
	}
	const collect=(m,p)=>addPhpCorpusCells(m,{candidate: corpusCandidate,phpCorpus: p},k=>receipts[k]);
	const all=new Map(original);assert.equal(collect(new Map(),{}),0);assert.equal(collect(all,pins),150);
	for(const [id,prior] of original) assert.deepEqual(all.get(id),prior);
	const only=new Map(original);collect(only,{"php-callables": pins["php-callables"]});
	assert.equal(only.has("php-native/closure/reviewed-ir/result"),true); assert.equal(only.has("php-native/list/reviewed-ir/callback-result"),false);
	assert.equal(all.has("php-native/alias/reviewed-ir/callback-result"),false);
	assert.equal(all.has("php-native/list/reviewed-ir/callback-result"),true);
	const untouched=new Map(original);assert.throws(()=>collect(untouched,{...pins,"php-structured-callables": pins["php-callables"]}));assert.deepEqual(untouched,original);
});

test("source staging preserves each original test byte-for-byte, including its fault and documentation paths",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-php-stage-"));
	try
	{
		for(const suite of Object.keys(phpSuites))
		{
			const filename=suite+".test.mjs",copy=await stageObservedPackageTest(root,filename,join(scratch,suite),scratch);
			assert.deepEqual(await readFile(copy),await readFile(join(root,"tests",filename)));
		}
		await assert.rejects(stageObservedPackageTest(root,"php-wasm-callables.test.mjs",scratch,scratch));
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});

test("historical lexical-mode controls bind the deployed archive, native libraries and both exact callers",()=>{
	for(const [suite,rows] of [["php-callables",legacy.primitiveRegression.report.reports],["php-structured-callables",legacy.report.reports]])
		for(const row of rows)
		{
			const facts=inspect(suite,row);
			assert.ok(facts.counts.weak>50000 && facts.counts.strict>50000); assert.notEqual(facts.sources.weak,facts.sources.strict);
		}
	const compounds=evidence("php-native-compounds-20260920").executions;
	for(const row of compounds)
	{
		assert.equal(row.php.packageReceipt.glibcMinimumVersion,"2.36");
		assert.throws(()=>inspect("php-compounds",row),/2\.38/u);
	}
});

test("missing modes, replaced public callers, mismatched loaded libraries and instrumented-only evidence are refused",()=>{
	const record=legacy.report.reports[0];
	for(const change of [
		r=>{r.installation.php.executions.pop();}
		, r=>{r.installation.php.consumerSources.strict=r.installation.php.consumerSources.weak;}
		, r=>{r.installation.php.deployment["weak.php"].sha256="0".repeat(64);}
		, r=>{r.installation.php.executions[1].observation.libraries={};}
		, r=>{r.sourceRemovedBeforeInstallation=false;}
		, r=>{r.publicCallsUninstrumented=false;}
		, r=>{r.faults.publicConsumersRepeatedAfterProbe=false;}
		, r=>{r.path="reviewed-ir";}
	]){
		const edited=structuredClone(record); change(edited); assert.throws(()=>inspect("php-structured-callables",edited));
	}
});

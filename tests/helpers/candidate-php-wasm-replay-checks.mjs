/** @file Historical controls and synthetic ledger joins never qualify a new candidate. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { wasmInstallObservations } from "../../scripts/lib/candidate-php-wasm-installed.mjs";
import { phpPositionFacts } from "../../scripts/lib/candidate-php-positions.mjs";
import { installedSuiteLanes,phpWasmFieldOrigin,checkInstalledSuiteOrigin } from "../../scripts/lib/candidate-installed-origin.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { addPhpWasmCells } from "../../scripts/lib/candidate-php-wasm-cells.mjs";
import { addPhpWasmFieldCells } from "../../scripts/lib/candidate-php-wasm-field-cells.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { phpCallableSignatures } from "./php-callable-fixture.mjs";
import { compoundReviewedIr } from "./compound-source-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { phpWasmStructuredCallableConsumer } from "./php-wasm-structured-callable-fixture.mjs";
import { phpWasmCollectionConsumer,phpWasmCollectionDocumentation,phpWasmCollectionRequest } from "./php-wasm-collection-fixture.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import { componentRecordFields } from "../../scripts/lib/candidate-component-record-fields.mjs";

const read=f=>readFile(new URL("../../"+f,import.meta.url),"utf8");
const legacy=async name=>JSON.parse(await read("docs/evidence/php-wasm-"+name+".json"));
const bySuite=async()=>[
	["callables",(await legacy("callables-20260919")).executions,callableReviewedIr(phpCallableSignatures),await read("tests/fixtures/callable-consumers/php-wasm.php")]
	, ["compounds",(await legacy("compounds-20260920")).executions,compoundReviewedIr(),await read("tests/fixtures/compound-consumers/php-wasm.php")]
	, ["structured-callables",(await legacy("structured-callables-20260925")).report.reports,structuredCallableReviewedIr(),await phpWasmStructuredCallableConsumer("ordinary-source")]
];
test("wasm32 claims need the installed caller, 32-bit bounds and the actual Lean binding",async()=>{
	for(const [fixture,,ir,source] of await bySuite())
	{
		const suite="php-wasm-"+fixture,scope=phpPositionFacts(suite,ir,source);
		const [n,comparison]=fixture==="compounds" ? [4,"same($tuple([$a, $b])"] : fixture==="callables" ? [19,"same($argument, $expected);"] : [8,"independent($result, $other)"];
		assert.equal(scope.scope.length,n);assert.throws(()=>phpPositionFacts(suite,ir,source.replaceAll(comparison,"ignored")));
		assert.throws(()=>phpPositionFacts(suite,ir,source.replaceAll("PHP_INT_SIZE === 4","PHP_INT_SIZE === 8")));
		assert.throws(()=>phpPositionFacts(suite,{...ir,declarations: []},source));
		if(fixture==="callables") assert.throws(()=>phpPositionFacts(suite,ir,source.replace("$cases['usize'] = $cases['uint32']","$cases['usize'] = $cases['uint64']")));
	}
});

test("wasm32 records require weak and strict source matches and the actual record checks in all twelve arrangements",async()=>{
	const {executions}=await legacy("collections-20260922"),suite="php-wasm-collections";
	for(const row of executions)
	{
		const e=row.phpWasm,set=e.packageSet,libs=Object.fromEntries(Object.entries(set.files).filter(([p])=>p.endsWith(".so")).map(([p,v])=>[p.split("/").at(-1),v]));
		const check=r=>wasmInstallObservations(suite,r,set,libs);assert.ok(check(row).checks>190000);assert.deepEqual(row.documentation,phpWasmCollectionDocumentation());
		for(const k of ["composer","embedded"]) assert.equal(e.requests[k],sha256(phpWasmCollectionRequest(k)));
		for(const mode of ["weak","strict"])
		{
			const s=phpWasmCollectionConsumer(mode,row.path);assert.equal(e.consumerSources[mode],sha256(s));
			assert.equal(componentRecordFields(suite,collectionReviewedIr(),s).length,21);
			assert.throws(()=>componentRecordFields(suite,collectionReviewedIr(),s.replaceAll("!callPublic('record_inspect'","true || skipped(")));
		}
		for(const edit of [x=>x.executions.pop(),x=>{x.executions[7].observation.calls=0;},x=>{x.executions[2].observation.documentation="";},x=>{x.executions[3].observation.word_bits=64;}])
		{const bad=structuredClone(row);edit(bad.phpWasm);assert.throws(()=>check(bad));}
	}
});

test("a record upload needs its own successful hosted job and a single selected suite",()=>{
	const l=phpWasmFieldOrigin,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: l.run,head_sha: l.verifier,head_branch: "ci/vo1224-"+l.tag+"/"+l.verifier,repository: repo,head_repository: repo,path: ".github/workflows/"+l.workflow,event: "create",status: "completed",conclusion: "success",run_attempt: 1};
	const steps=[...l.setup,l.execution,"Retain "+l.only+" originals"].map(name=>({name,conclusion: "success"})).concat(l.skippedUploads.map(s=>({name: "Retain "+s+" originals",conclusion: "skipped"})));
	const job={id: l.job,run_id: l.run,head_sha: l.verifier,name: l.title,labels: ["ubuntu-24.04"],run_attempt: 1,status: "completed",conclusion: "success",steps,started_at: "2026-12-08T00:00:00Z",completed_at: "2026-12-08T01:00:00Z"};
	const a={name: "candidate-"+l.only+"-"+corpusCandidate+"-"+l.verifier,workflow_run: {id: l.run,head_sha: l.verifier},expired: false,digest: "sha256:"+sha256("control"),id: 1,size_in_bytes: 10,created_at: "2026-12-08T00:15:00Z"};
	checkInstalledSuiteOrigin(l,l.only,run,job,a);
	assert.throws(()=>checkInstalledSuiteOrigin(installedSuiteLanes.phpWasm,l.only,run,job,a));
	assert.throws(()=>checkInstalledSuiteOrigin(l,l.only,{...run,conclusion: "failure"},{...job,conclusion: "failure"},a));
	assert.throws(()=>checkInstalledSuiteOrigin(l,l.only,run,{...job,steps: steps.slice(0,-1)},a));
});

test("record ledger joins only distinct fields, and rejects a missing public execution without partial credit",async()=>{
	const lane=phpWasmFieldOrigin,h=sha256("control"),originals={first: {report: h,tap: h},second: {report: h,tap: h}};
	const sourceInputs=Object.fromEntries(await Promise.all(lane.verifierInputs.map(async p=>[p,sha256(await read(p))])));
	const {executions}=await legacy("collections-20260922"),tools={},drivers={};
	const rows=executions.map(row=>{
		const e=row.phpWasm,set=e.packageSet,libs=Object.fromEntries(Object.entries(set.files).filter(([k])=>k.endsWith(".so")).map(([k,v])=>[k.split("/").at(-1),v]));
		for(const k of ["browser.mjs","driver.mjs","node.mjs"]) drivers[k]=e.deployment[k].sha256;
		tools[row.path]=Object.fromEntries(["PhpNode.mjs","PhpWeb.mjs","package.json"].map(k=>[k,e.host.files[k].sha256]));
		const installed={...wasmInstallObservations(lane.only,row,set,libs),component: set.componentIdentity,loader: set.loaderIdentity,driver: e.driverSha256,node: e.nodeSha256,browser: e.browserSha256,sources: e.consumerSources,requests: e.requests};
		const fields=componentRecordFields(lane.only,collectionReviewedIr(),phpWasmCollectionConsumer("weak",row.path));
		return {path: row.path,packages: row.packages,receipt: row.receiptSha256,model: row.modelSha256,binding: row.bindingIrSha256,sourceTree: row.sourceTreeSha256,set: h,runtime: set.runtimeIdentity,fields,installed,calls: e.executions.map(x=>[x.realm,x.arrangement,x.loading,x.mode,x.observation.checks])};
	});
	const hosted={upload: 1,bytes: 1,digest: "sha256:"+h,attempt: 1,conclusion: "success"};
	const data={candidate: corpusCandidate,schemaVersion: 1,scope: lane.scope,suite: lane.only,verifier: lane.verifier,run: lane.run,job: lane.job,hosted,rows,tools,drivers,sourceInputs,originals,log: h,comparison: h,test: sha256(await read("tests/"+lane.only+".test.mjs"))};
	const baseline=()=>new Map(rows.flatMap(r=>["nat","string","array"].map(s=>[["php-wasm",s,r.path,"field"].join("/"),{evidence: s==="array" ? "php-wasm-compounds" : "php-wasm-structured-callables"}])));
	const project=(r,m)=>{const raw=canonicalJson(r);return addPhpWasmFieldCells(m,{candidate: corpusCandidate,phpWasmRecordFields: {sha256: sha256(raw),voComment: 1,digest: hosted.digest,upload: hosted.upload}},()=>raw);};
	const exact=baseline();assert.equal(project(data,exact),36);assert.equal(exact.size,42);
	for(const edit of [r=>r.rows[1].calls.pop(),r=>{r.rows[1].installed.sources.strict=r.rows[0].installed.sources.strict;},r=>r.rows[0].packages[0].requires.pop(),r=>{r.hosted.conclusion="failure";}])
	{const bad=structuredClone(data),m=baseline();edit(bad);assert.throws(()=>project(bad,m));assert.deepEqual(m,baseline());}
});

test("the original wasm32 compound report requires all twelve installs, lazy boundaries and actual bundled library bytes",async()=>{
	const {executions}=await legacy("compounds-20260920");
	for(const row of executions)
	{
		const set=row.phpWasm.packageSet,libs=Object.fromEntries(Object.entries(set.files).filter(([p])=>p.endsWith(".so")).map(([p,v])=>[p.split("/").at(-1),v]));
		const check=r=>wasmInstallObservations("php-wasm-compounds",r,set,libs);
		assert.ok(check(row).checks>40000);
		for(const edit of [
			e=>e.executions.pop()
			, e=>{e.executions[0].realm="chromium";}
			, e=>{e.executions.find(x=>x.loading==="lazy").phases[0].libraries=Object.keys(libs);}
			, e=>{e.executions[0].observation.word_bits=64;}
			, e=>{e.executions[0].observation.api="/elsewhere/Api.php";}
			, e=>{delete e.deployment[Object.keys(e.deployment).find(p=>p.startsWith("bundled/assets/") && p.endsWith(".so"))];}
			, e=>{e.offlineInstall=false;}
			, e=>{e.executions[0].phases.at(-1).libraries.pop();}
		]){
			const copy=structuredClone(row);edit(copy.phpWasm);assert.throws(()=>check(copy));
		}
	}
});

test("each PHP-Wasm suite earns only its own public cells without multiplying realms or counting erased aliases",async()=>{
	const lane=installedSuiteLanes.phpWasm,pins={},receipts={},h=sha256("control"),pass={tap: h,report: h};
	for(const [i,[fixture,reports,ir,src]] of (await bySuite()).entries())
	{
		const suite="php-wasm-"+fixture,compound=fixture==="compounds",routes={};
		const rows=reports.map(r=>{
			const e=r.phpWasm??r,checks=e.executions[0].observation?.checks??e.checks;
			const libraries={"php8.4-lb_stub.so": {bytes: 4,sha256: h},"liblean_bridge_php_wasm_copied_stub.so": {bytes: 4,sha256: h}};
			const programs=Object.fromEntries((compound ? ["browser.mjs","driver.mjs","node.mjs"] : ["browser.mjs","driver.mjs","entry.mjs","index.html","node.mjs"]).map(x=>[x,h]));
			routes[r.path]={checks,observations: h,component: h,loader: h,browserVersion: e.browserVersion,libraries,programs,sources: {strict: h,weak: sha256("weak")},tools: {node: h,browser: h,host: {"PhpNode.mjs": h,"PhpWeb.mjs": h,"package.json": h}}};
			const calls=e.executions.map(x=>[x.realm,x.arrangement,x.loading,x.mode,checks]);
			return {path: r.path,packages: r.packages,receipt: r.receiptSha256,model: r.modelSha256,binding: r.bindingIrSha256,sourceTree: r.sourceTreeSha256,set: h,runtime: r.packages[0].runtimeIdentity,calls};
		});
		const hosted={upload: i+1,digest: "sha256:"+h,bytes: 100,attempt: 1,conclusion: "failure"};
		const testHash=sha256(await read("tests/"+suite+".test.mjs"));
		const data={schemaVersion: 1,scope: lane.scope,candidate: corpusCandidate,suite,run: lane.run,job: lane.job,verifier: lane.verifier,test: testHash,log: h,comparison: h,hosted,originals: {first: pass,second: pass},positions: phpPositionFacts(suite,ir,src),routes,rows};
		receipts[suite]=canonicalJson(data);pins[suite]={upload: hosted.upload,digest: hosted.digest,voComment: 1,sha256: sha256(receipts[suite])};
	}
	const collect=(m,p,bytes=receipts)=>addPhpWasmCells(m,{candidate: corpusCandidate,phpWasmCorpus: p},k=>bytes[k]);
	const all=new Map();assert.equal(collect(all,{}),0);assert.equal(collect(all,pins),228);assert.ok([...all.keys()].every(k=>k.startsWith("php-wasm/")));
	assert.ok(all.has("php-wasm/closure/reviewed-ir/result") && !all.has("php-wasm/alias/reviewed-ir/callback-result"));
	const partial=new Map();assert.equal(collect(partial,{"php-wasm-callables": pins["php-wasm-callables"]}),156);assert.ok(!partial.has("php-wasm/list/reviewed-ir/callback-result"));
	const suite="php-wasm-structured-callables";
	for(const edit of [r=>r.rows[1].calls.pop(),r=>{r.rows[0].packages[0].target="php-native";},r=>{r.suite="php-wasm-callables";},r=>{r.routes["ordinary-source"].tools.browser="";}])
	{
		const r=JSON.parse(receipts[suite]);edit(r);const raw=canonicalJson(r),m=new Map();
		assert.throws(()=>collect(m,{...pins,[suite]: {...pins[suite],sha256: sha256(raw)}},{...receipts,[suite]: raw}));assert.equal(m.size,0);
	}
});

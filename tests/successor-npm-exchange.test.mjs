/** @file Controls for the public-name npm exchange reader; frozen caller observations do not count toward release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {fiveIdentityPositions} from "../scripts/lib/candidate-five-identity-cells.mjs";
import {installedArtifactName} from "../scripts/lib/candidate-installed-origin.mjs";
import {checkExchangeNpmClient} from "../scripts/lib/successor-npm-exchange-clients.mjs";
import {exchangeNpmSuites,exchangeSuiteEvents,npmExchangeArtifact,npmExchangeLane} from "../scripts/lib/successor-npm-exchange-origin.mjs";
import {namedExchangePositions,npmExchangePins} from "../scripts/lib/successor-npm-exchange-positions.mjs";
import {readFileSync} from "node:fs";
import {sha256} from "../src/capsule/node.mjs";

for(const [suite,[pin]] of Object.entries(npmExchangePins))test(suite+": verify installed identity, dependency graphs and each relocated npm realm",()=>{
	const path="docs/evidence/successor-c601940/npm-"+suite+"-exchange-hosted.json";
	let raw;
	try
	{raw=readFileSync(new URL("../"+path,import.meta.url));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;raw=execFileSync("git",["show","HEAD:"+path]);}
	assert.equal(sha256(raw),pin);const r=JSON.parse(raw),ids=namedExchangePositions(suite,r);
	assert.equal(new Set(ids).size,({ticket: 50,tariff: 40,"application-callbacks": 30})[suite]);
	const name=suite==="ticket"?"incoming":suite;
	for(const change of [v=>{v.hosted.upload++;},v=>{v.positions.pop();},v=>{v.named.rows.reviewed[name].browsers.react.framework.pop();},v=>{v.named.rows.ordinary[name].node.resolved.direct["@lean-bridge/runtime"]="manual";},v=>{delete v.named.rows.reviewed[name].browsers.plain.relocated.webkit;}])
	{const bad=structuredClone(r);change(bad);assert.throws(()=>namedExchangePositions(suite,bad));}
});

const snapshot=suite=>JSON.parse(execFileSync("git",["show","HEAD:docs/evidence/candidate-226b7fe8/npm-"+suite+".json"],{cwd: new URL("../",import.meta.url)}));
test("a sibling's identical status line neither duplicates nor substitutes for the selected execution",()=>{
	const start=s=>"##[group]Run bash ../verifier/scripts/run-successor-npm-exchange.sh "+s,end="##[group]Run actions/upload-artifact@v7";
	const same="ordinary first relocated JS, emitted TS, Chromium, Firefox and WebKit";
	const log=[start("tariff"),same,"tariff-only",end,start("application-callbacks"),same,end];
	assert.deepEqual(exchangeSuiteEvents(log,"tariff"),[same,"tariff-only"]);
	assert.deepEqual(exchangeSuiteEvents(log,"application-callbacks"),[same]);
	assert.deepEqual(exchangeSuiteEvents(log.filter((_,i)=>i!==5),"application-callbacks"),[]);
	assert.throws(()=>exchangeSuiteEvents([...log,start("tariff")],"tariff"));
	assert.throws(()=>exchangeSuiteEvents(log.filter(e=>e!==end),"tariff"));
});
test("public programs determine the placements, not claims from the uploaded report",()=>{
	const positions=[];
	for(const suite of exchangeNpmSuites)
	{
		const r=snapshot(suite),ids=fiveIdentityPositions(r,"npm-"+suite);
		assert.equal(ids.length,({ticket: 50,tariff: 40,"application-callbacks": 30})[suite]);positions.push(...ids);
		r.rows[0].contract.placements.push("fin/result");assert.throws(()=>fiveIdentityPositions(r,"npm-"+suite));
	}
	assert.equal(new Set(positions).size,120);
});
test("a different suite, expired artifact or failed selected step cannot supply exchange evidence",()=>{
	const lane=npmExchangeLane("ticket",11,12),v=lane.verifier,repository={id: 9,full_name: "seanmorris/lean-bridge"},ref="ci/vo1224-"+lane.tag+"/"+v;
	const run={id: 11,head_sha: v,head_branch: ref,repository,head_repository: repository,event: "create",path: ".github/workflows/"+lane.workflow,status: "completed",run_attempt: 1,conclusion: "failure"};
	const job={id: 12,run_id: 11,run_attempt: 1,head_sha: v,name: lane.title,runner_group_name: "GitHub Actions",labels: ["ubuntu-24.04"],status: "completed",conclusion: "failure",started_at: "2026-01-01T00:00:00Z",completed_at: "2026-01-01T00:10:00Z",steps: []};
	const step=(name,conclusion)=>job.steps.push({name,number: job.steps.length+1,conclusion});
	for(const name of lane.setup)step(name,"success");
	for(const name of exchangeNpmSuites)
	{
		const l=npmExchangeLane(name,11,12);step(l.execution,name==="ticket"?"success":"failure");step(l.uploadStep,name==="ticket"?"success":"skipped");
	}
	const a={id: 13,name: installedArtifactName(lane,lane.only),size_in_bytes: 200,digest: "sha256:"+"a".repeat(64),created_at: "2026-01-01T00:05:00Z",expired: false,workflow_run: {id: 11,head_sha: v,head_branch: ref,repository_id: 9,head_repository_id: 9}};
	const page={total_count: 1,artifacts: [a]},check=f=>npmExchangeArtifact(lane,f.run,f.job,f.page),good={run,job,page};assert.equal(check(good).id,a.id);
	for(const mutate of [f=>{f.page.artifacts[0].name=installedArtifactName(lane,"npm-tariff");},f=>{f.page.artifacts[0].expired=true;},f=>{f.job.steps.find(s=>s.name===lane.execution).conclusion="failure";},f=>{f.job.steps[0].number=99;},f=>{f.page.artifacts[0].workflow_run.head_repository_id++;}])
	{const bad=structuredClone(good);mutate(bad);assert.throws(()=>check(bad));}
});
test("reject a direct runtime, swapped React graph, missing engine or wrong relocated worker result",()=>{
	const r=snapshot("ticket"),facts=r.rows[0],{engines,replay}=facts.consumers.ticket,pkg="owned-aggregates",rt="@lean-bridge/runtime",version="test-runtime";
	const plain={direct: {[pkg]: "1.0.0"},packages: {[pkg]: {archive: facts.component,dependencies: {[rt]: version}},[rt]: {archive: facts.runtime,version}}};
	const react={framework: ["react","react-dom","scheduler"],resolved: {direct: {...plain.direct,react: "1","react-dom": "1"},packages: {...plain.packages,react: {},"react-dom": {dependencies: {scheduler: "1"}},scheduler: {}}}};
	const node={...replay,resolved: plain},report={sourceHashes: r.sources.ticket,installedBytes: [facts.core,facts.main].sort()},plainEntry="a".repeat(64);
	const evidence={facts,node,react,pkg,report,engines,plainEntry};
	const original={node,browsers: {},receipt: facts.receipt};
	for(const kind of ["plain","react"])
	{
		const isReact=kind==="react",first=Object.fromEntries(Object.entries(engines).map(([k,{version,observations}])=>[k,{version,observations: isReact?observations:{page: observations.page,worker: observations.worker}}]));
		original.browsers[kind]={first,relocated: structuredClone(first),entrySha256: isReact?report.sourceHashes["page.mjs"]:plainEntry,assets: report.installedBytes,resolved: isReact?react.resolved:plain,framework: isReact?react.framework:[]};
	}
	checkExchangeNpmClient(original,evidence);
	for(const mutate of [r=>{r.node.resolved.direct[rt]=version;},r=>{r.browsers.react.resolved=plain;},r=>{delete r.browsers.plain.first.webkit;},r=>{r.browsers.plain.relocated.firefox.observations.worker={};},r=>{r.browsers.react.entrySha256=plainEntry;}])
	{const wrong=structuredClone(original);mutate(wrong);assert.throws(()=>checkExchangeNpmClient(wrong,evidence));}
});

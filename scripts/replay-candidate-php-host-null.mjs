/** @file Authenticate and replay one completed PHP profile without rebuilding the release or running the producer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {checkPhpNullRelease} from "./lib/candidate-php-null-replay.mjs";
import {scriptingNullAuthor} from "./lib/candidate-scripting-null-author.mjs";

const [checkout,profile,destination,...args]=process.argv.slice(2);assert.ok(checkout && destination && !args.length && ["php-native","php-wasm"].includes(profile));const wasm=profile==="php-wasm";
const cwd=await realpath(checkout),git=(...opts)=>execFileSync("git",opts,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {load,configure,review,reviewSha,semantic}=await scriptingNullAuthor(cwd,blob),{phpHostNullSettings}=await load("tests/helpers/php-host-null-fixture.mjs");
const routes=["ordinary-source","reviewed-ir"],trees={},scratch=await mkdtemp(join(tmpdir(),"lb-php-null-author-"));
try
{for(const [i,p] of routes.entries()) trees[p]=(await configure(join(scratch,p),i===0?"ordinary":"reviewed",{[profile]: phpHostNullSettings[wasm?"wasm":"native"]})).tree;}
finally
{await rm(scratch,{recursive: true});}
assert.notEqual(trees[routes[0]],trees[routes[1]]);if(destination==="--preflight")
{console.log(profile+" independent author trees: "+JSON.stringify(trees));process.exit(0);}
const runId=48154452221,jobId=147789953477,verifier="fbf97b6105ffeb749fbd6269cc648913ee89f8bb",tag="php-host-null",suite=tag+"-"+(wasm?"wasm":"native");
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run),list=api("runs/"+runId+"/artifacts?per_page=100");
const label=wasm?"wasm32":"native",execution="Install and execute both "+label+" PHP releases twice",uploadStep="Retain both original "+label+" PHP releases and checks";
const setup=["Check out the verifier","Check out the immutable candidate","Verify both PHP fixtures and install the native tools"];
if(wasm) setup.push("Check out the exact Lean runtime sources","Install the locked PHP-Wasm SDK and Chromium","Build the pinned shared wasm32 runtime");
const lane={verifier,run: runId,job: jobId,host: profile,tag,only: suite,workflow: "candidate-php-host-null.yml",title: "Installed nullable values in PHP CLI and PHP-Wasm",setup: [...setup,execution],execution: "Require both installed profiles",uploadStep,maxMiB: wasm?185:230};
const found=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+verifier);assert.equal(found.length,1);const a=api("artifacts/"+found[0].id);assert.equal(a.id,found[0].id);
checkInstalledSuiteOrigin(lane,suite,run,job,a);assert.ok(job.steps.find(s=>s.name===execution).number<job.steps.find(s=>s.name===uploadStep).number);
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
const json=async p=>{const raw=await readFile(p),o=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(o));return o;},digest=o=>sha256(canonicalJson(o));
const exact=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	const c=await json(join(root,"comparison.json")),messages=[],records=[],rows=[],files=["comparison.json"];
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.profile,c.reviewSha,c.records.map(r=>r.pass)],[1,candidate,verifier,profile,reviewSha,["first","second"]]);
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{assertHostNullPhpReport}=await load("tests/helpers/host-null-php-report.mjs");
	const callerPath="tests/fixtures/host-null-consumers/php.php",testPath="tests/"+(wasm?"php-wasm-host-null":"php-host-null")+".test.mjs";
	for(const p of [callerPath,testPath,"scripts/check-host-null-php-reports.mjs","tests/helpers/php-host-null-fixture.mjs"]) assert.ok(Object.hasOwn(c.inputs,p));
	for(const [p,h] of Object.entries(c.inputs)) assert.equal(sha256(blob(p)),h);
	for(const record of c.records)
	{
		const {pass}=record,messagesPrefix=profile+" "+pass,dir=join(root,pass),tap=await readFile(join(dir,"run.tap")),report=await json(join(dir,"report.json"));
		assert.equal(sha256(tap),record.tap);assert.equal(digest(report),record.report);files.push(pass+"/report.json",pass+"/run.tap");
		checkCorpusTap(tap.toString(),wasm?"installed PHP-Wasm HostNull preserves all five positions in Node and Chromium":"installed native PHP HostNull preserves all five positions on both author routes");
		assert.deepEqual(await assertHostNullPhpReport(report,profile,join(root,"packages")),record.validation);
		assert.deepEqual(record.facts.map(x=>x.route),routes);const installed=[];
		for(const [i,row] of report.reports.entries())
		{
			const fact=record.facts[i],dir=join(root,"packages",row.path),receipt=await json(join(dir,"package-set-receipt.json"));
			const checked=await checkPhpNullRelease(dir,row,{tree: trees[row.path],review,semantic},load);
			assert.deepEqual(fact,{route: row.path,tree: checked.tree,binding: checked.binding,model: checked.model,receipt: checked.receipt,packages: checked.packages,profile: receipt.profiles[0]});
			if(pass==="first") files.push(...["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].map(n=>"packages/"+row.path+"/"+n));
			installed.push(checked);
		}
		messages.push(messagesPrefix+": run both original installed callers",messagesPrefix+" checked reports and releases: "+digest(record));
		rows.push(installed);records.push({pass,report: record.report,tap: record.tap,comparison: digest(record)});
	}
	assert.deepEqual(c.records[0].facts,c.records[1].facts);assert.deepEqual(rows[0],rows[1]);assert.deepEqual(await nativeArtifactPaths(root),files.sort());
	const [ordinary,reviewed]=rows[0];assert.notEqual(ordinary.binding,reviewed.binding);assert.notEqual(ordinary.model,reviewed.model);assert.equal(ordinary.runtime,reviewed.runtime);
	for(const row of rows[0])
	{
		if(wasm)
		{
			assert.ok(events.includes(row.runtime+"  build/candidate-runtime/php-wasm-runtime/runtime.json"));
			assert.ok(events.some(e=>e.startsWith(row.node+"  /") && e.endsWith("/node")));
			assert.ok(events.some(e=>e.startsWith(row.browser+"  /")));assert.ok(events.some(e=>e.includes(row.browserVersion)));
		}
		else
		{assert.ok(events.includes(row.host+"  /usr/bin/php"));assert.ok(events.includes(row.composer+"  /usr/bin/composer"));}
	}
	messages.push(profile+" verified original HostNull comparison "+digest(c));assert.deepEqual(events.filter(s=>s.startsWith(profile+" first") || s.startsWith(profile+" second") || s.startsWith(profile+" verified original HostNull comparison ")),messages);
	return {inputs: c.inputs,reviewSha,comparison: digest(c),records,rows: rows[0]};
});clean();
const hosted={run: runId,job: jobId,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const bytes=canonicalJson({schemaVersion: 1,scope: suite,candidate,verifier,profile,hosted,log: sha256(log),...exact});
await writeFile(resolve(destination),bytes,{flag: "wx"});console.log("Authenticated "+profile+" nullable releases: "+sha256(bytes));

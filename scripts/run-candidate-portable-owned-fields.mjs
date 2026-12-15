/** @file Produce four exact package sets twice, using the candidate's unmodified source-free consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {stagePortableOwnerTest,checkPortableOwnerCapture} from "./lib/repaired-portable-owner-builds.mjs";
import {fieldHosts,fieldRoutes,portableOwnedTrees,portableOwnedCaller,portableOwnedFieldSites,checkPortableOwnedObservation,ownedFieldDigest as hash} from "./lib/candidate-portable-owned-fields.mjs";
const [checkout,dest,...extra]=process.argv.slice(2),repair=extra.length>0;assert.ok(checkout&&dest);assert.deepEqual(extra,repair?["--repair"]:[]);const candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const load=p=>import(pathToFileURL(join(cwd,p))),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",candidate+":"+p);
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const {ownedCheckedRecordLanguageSelection: select}=await load("tests/helpers/owned-checked-record-language-fixture.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{parseOwnedCheckedRecordTap}=await load("tests/helpers/owned-checked-record-hosted-output.mjs");
const fixture="tests/fixtures/onboarding/owned-checked-records",entry="tests/owned-checked-record-language-packaging.test.mjs",source=get(fixture+"/OwnedCheckedRecords.lean");
assert.equal(sha256(source),"65226b9f8cafb1ff9e5c54dd680efc2939158fd9c4be1da2aaf8c069c1e1eb89");assert.deepEqual(await readFile(join(cwd,entry)),get(entry));
const authorities={},inputs={entry: sha256(get(entry)),source: sha256(source),routes: authorities};
for(const route of fieldRoutes)
{
	const selected=select(route,fieldHosts),full=!selected.resultOnly,tmp=await mkdtemp(join(tmpdir(),"lb-checked-field-author-"));
	try
	{
		const root=join(tmp,"project");await cp(join(cwd,fixture),root,{recursive: true});
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(selected.configuration));
		if(selected.authorRoute==="reviewed")await writeFile(join(root,"api.binding-ir.json"),canonicalJson(selected.reviewedIr),{flag: "wx"});
		authorities[route]={tree: (await inspectLeanProject(root)).sourceTreeSha256,review: hash(selected.reviewedIr),sites: portableOwnedFieldSites(selected.reviewedIr,full),callers: Object.fromEntries(fieldHosts.map(h=>[h,portableOwnedCaller(get,h,full)]))};
	}finally
	{await rm(tmp,{recursive: true});}
}
assert.deepEqual(Object.fromEntries(Object.entries(authorities).map(([r,x])=>[r,x.tree])),portableOwnedTrees);
assert.equal(hash(inputs),"a82bea8f7cace59f8522bfa96544ab11ea7b9589934ec5af58d3156c1da62762");
if(dest==="--preflight")
{console.log(canonicalJson(inputs));process.exit(0);}
const out=resolve(dest),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
assert.equal(process.env.GITHUB_ACTIONS,"true","Builds run in a fresh GitHub checkout only");
assert.equal(cwd,await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));assert.equal(out,join(process.env.GITHUB_WORKSPACE,"portable-owned-fields"));
const folder=join(cwd,"build/owned-checked-record-language-packaging");
const save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const control=join(out,"control"),trials=[],captures={},compilerRoots=new Set();await mkdir(out);await mkdir(control);
for(const [pass,command,version] of [["first",process.env.PY311,"3.11.18"],["second",process.env.PY312,"3.12.16"]])
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-checked-field-pass-"));const stage=join(control,pass);await mkdir(stage);
	try
	{
		assert.equal(execFileSync(command,["-I","--version"],{encoding: "utf8"}).trim(),"Python "+version);
		const instrumented=repair?await stagePortableOwnerTest(cwd,entry,get(entry),stage,pass):null;
		console.log(pass+": exercising four clean owned-field package sets");
		let tap;try
		{tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",instrumented?.test??entry],{cwd,timeout: 95*60_000,maxBuffer: 12<<20,env: {...process.env,TMPDIR: scratch,XDG_CACHE_HOME: join(scratch,"cache"),LEAN_BRIDGE_PYTHON: command,LEAN_BRIDGE_OWNED_CHECKED_RECORD_LANGUAGE_TEST: "1",LEAN_BRIDGE_OWNED_CHECKED_RECORD_LANGUAGE_PROFILES: fieldHosts.join(","),LEAN_BRIDGE_OWNED_CHECKED_RECORD_LANGUAGE_ROUTES: fieldRoutes.join(",")}});}
		catch(e)
		{if(e.stdout)await writeFile(join(stage,"run.tap"),e.stdout,{flag: "wx"});console.error(String(e.stdout??"").slice(-9000));throw e;}
		await writeFile(join(stage,"run.tap"),tap,{flag: "wx"});const parsed=parseOwnedCheckedRecordTap(tap.toString());
		assert.deepEqual(parsed.tests,["owned checked-record language generators preserve the exact API modes","owned checked-record language consumers and recurring workflow stay registered",...fieldRoutes.map(r=>"installed "+r+" owned checked records execute through selected language archives")]);
		const raw=await readFile(join(folder,"report.json")),report=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(report));await writeFile(join(stage,"report.json"),raw,{flag: "wx"});
		assert.deepEqual([report.selectedProfiles,report.reports.map(t=>t.route)],[fieldHosts,fieldRoutes]);const cases={};
		for(const r of report.reports)
		{
			const {route}=r,full=route.endsWith("-full"),spec=authorities[route],retained=r.retainedPackageSet;
			assert.equal(retained.path,"evidence/combined-"+hash(fieldHosts).slice(0,12)+"/"+route+"/handoff");
			const handoff=join(folder,retained.path);
			const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			assert.deepEqual(r.packageSetReceipt,receipt);assert.equal(result.receiptSha256,retained.receiptSha256);assert.equal(receipt.source.treeSha256,spec.tree);
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
			for(const k of ["sourceUnchanged","sourceFreeInstallation","relocatedInstallation","handoffRemovedBeforeRelocatedExecution","deterministicReassembly","exactApiMode"])assert.equal(r[k],true,k);
			for(const k of ["constructorRejectionAndRecovery","earlyAndLateRejection","unchangedRejectedInputs"])assert.equal(r[k],full,k);
			const hosts=Object.fromEntries(fieldHosts.map(h=>[h,checkPortableOwnedObservation(r,h,full,version)]));
			assert.ok(parsed.diagnostics.includes(route+": "+fieldHosts.map(h=>h+"="+hosts[h].checks).join(", ")));
			cases[route]={receipt: result.receiptSha256,tree: spec.tree,binding: r.bindingIrSha256,hosts};
			if(repair)
			{const dir=join(instrumented.records,route),data=JSON.parse(await readFile(join(dir,"data.json"))),capture=JSON.parse(await readFile(join(dir,"capture.json")));checkPortableOwnerCapture(capture,data,compilerRoots);assert.deepEqual(data.receipt,receipt);for(const host of fieldHosts)assert.deepEqual(data.component,r.componentReceipts[host]);(captures[pass]??={})[route]={capture: hash(capture),data: hash(data)};}
			await mkdir(join(out,route),{recursive: true});await rename(handoff,join(out,route,pass));
		}
		const trial={pass,python: version,tap: sha256(tap),report: sha256(raw),cases};trials.push(trial);
		if(repair)
		{await save(join(stage,"instrumentation.json"),{source: instrumented.source,instrumented: instrumented.instrumented,wrapper: instrumented.wrapper});await rm(join(stage,"instrumented"),{recursive: true});}
		console.log(pass+" verified owned fields "+hash(cases));
	}finally
	{await rm(scratch,{recursive: true});}
}
assert.deepEqual(trials[0].cases,trials[1].cases);guard();
if(repair)
{assert.equal(compilerRoots.size,16);for(const route of fieldRoutes)await rm(join(out,route,"second"),{recursive: true});}
const c={schemaVersion: 1,candidate,verifier,inputs,trials,...repair?{captures}: {}};
await save(join(control,"comparison.json"),c);console.log("Verified installed portable owned fields "+hash(c));

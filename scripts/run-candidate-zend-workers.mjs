/** @file Build the immutable Zend worker release twice, then install, move and rerun its independent application pair. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {exerciseZendWorkerPair,zendWorkerOutputs} from "./lib/candidate-zend-worker-deploy.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkZendWorkerBuilds,repairedZendWorkerFixture,zendWorkerControl} from "./lib/repaired-zend-worker-builds.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,destination,...extra]=args;assert.ok(checkout && destination && !extra.length);
const product=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout);assert.equal(await realpath(process.cwd()),cwd);
const git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=path=>import(pathToFileURL(join(cwd,path)).href);
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {prepareZendAuthorProject}=await load("tests/helpers/php-wasm-zend-project.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const fixture="tests/fixtures/php-wasm-task-owner/",testFile="tests/helpers/php-wasm-zend-packages.mjs";
const paths=[
	testFile
	, "tests/helpers/php-wasm-task-installed.mjs"
	, "tests/helpers/php-wasm-task-browser.mjs"
	, "tests/helpers/php-wasm-zend-project.mjs"
	, "tests/helpers/javascript-wasm-installed-browser.mjs"
	, ...["ZendMembers.lean","zend-installed.php","zend-functions.php","installed.mjs","installed-realms.mjs","zend-trap.php","trap.mjs"].map(name=>fixture+name)
	, "tests/fixtures/php-host-tasks/Workshop.lean"
	, "tests/fixtures/php-host-tasks/lean-bridge.exports.json"
	, "tests/fixtures/c-host-closures/Closures.lean"];
const sources={};for(const path of paths)
{const bytes=git("show",product+":"+path);assert.deepEqual(await readFile(path),bytes);sources[path]=sha256(bytes);}
const component={peer: "sidekick",ordinary: "workshop",reviewed: "workshop"};
/**
 * Check the selected source or reviewed binding before packaging.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param ir - Public binding IR for this author route.
 */
async function author(route,ir)
{
	const root=await mkdtemp(join(tmpdir(),"zend-worker-author-"));
	try
	{
		const {project,configPath,cfg}=await prepareZendAuthorProject(root,component[route],true,false,false);
		if(route==="reviewed")
		{
			delete cfg.exports;await writeFile(configPath,canonicalJson(cfg));
			await writeFile(join(project,"workshop.binding-ir.json"),canonicalJson(ir));
		}
		const {sourceTreeSha256}=await inspectLeanProject(project);
		return {tree: sourceTreeSha256,config: sha256(await readFile(configPath)),hosts: sha256(await readFile(join(project,cfg.hostImports)))};
	}finally
	{await rm(root,{recursive: true});}
}
const historical=repair?await zendWorkerControl():null,fixtureText=repair?repairedZendWorkerFixture(await readFile(testFile),cwd):null;
if(repair)
{
	assert.deepEqual(sources,historical.old.sources);
	for(const role of ["ordinary","peer","reviewed"])
	{
		const {tree,config,hosts}=historical.old.archives[role];assert.deepEqual(await author(role,historical.review),{tree,config,hosts});
	}
}
if(destination==="--preflight")
{if(repair)console.log("Verified frozen Zend input, three author trees and all six original application files");else for(const r of ["ordinary","peer"])console.log(r,await author(r));process.exit(0);}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const dest=resolve(destination),control=join(dest,"control");await mkdir(dest);await mkdir(control);
const save=(path,value)=>writeFile(path,canonicalJson(value),{flag: "wx"});
const host=await realpath(process.env.LEAN_BRIDGE_PHP_WASM_HOST);
const lock=JSON.parse(await readFile(join(host,"../../package-lock.json")));
const engine=lock.packages["node_modules/php-wasm"];assert.deepEqual([engine.version,engine.integrity],
	["0.1.0","sha512-8mqAUqYugBMT6YR8RC/5K2juvm31zO+KPdWI1Aij6KqFroCoDYSq2tLWTuIpJKx6Nq8o6gnI2jq5yjo3tK62hw=="]);
const trials={},captures=[];
for(const pass of ["first","second"])
{
	const scratch=await mkdtemp(join(tmpdir(),"zend-clean-build-")),uploads=join(dest,pass),original=join(scratch,"original");
	await mkdir(uploads);const rows={};
	try
	{
		const testPath=repair?join(scratch,"zend-installed.test.mjs"):testFile;
		if(repair)await writeFile(testPath,fixtureText,{flag: "wx"});
		const command=["--test","--test-reporter=tap","--test-concurrency=1",testPath];
		const env={...process.env,LEAN_BRIDGE_PHP_ZEND_PACKAGE_OUTPUT: scratch,LEAN_BRIDGE_PHP_ZEND_OBJECT_OUTPUT: original};
		if(repair)
		{env.LEAN_BRIDGE_CACHE="off";delete env.LEAN_BRIDGE_CACHE_DIRECTORY;env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES=join(scratch,"captures");await mkdir(env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES);}
		for(const key of ["NODE_TEST_CONTEXT","LEAN_BRIDGE_PHP_ZEND_PACKAGE_REPLAY","LEAN_BRIDGE_PHP_ZEND_STANDALONE","LEAN_BRIDGE_PHP_ZEND_RECORDS","LEAN_BRIDGE_PHP_WASM_TASK_RELEASE"])delete env[key];
		let tap;
		try
		{tap=execFileSync(process.execPath,command,{cwd,env,timeout: 40*60000,maxBuffer: 8<<20,encoding: "utf8"});}
		catch(error)
		{console.error(error.stdout?.slice(-9000));throw error;}
		assert.match(tap,/^ok 1 - installed PHP-Wasm packages bind PHP classes on both author routes$/mu);assert.match(tap,/^# pass 1$/mu);assert.match(tap,/^# skipped 0$/mu);
		await writeFile(join(control,pass+".tap"),tap,{flag: "wx"});
		const roots=(await readdir(scratch)).filter(n=>n.startsWith("zend-packages-"));assert.equal(roots.length,1);
		let ordinary;
		for(const route of ["peer","ordinary","reviewed"])
		{
			const target=join(uploads,route),{receipt,receiptSha256}=await retainPackageSetEvidence(join(scratch,roots[0],route),target);
			const p=receipt.packages.find(p=>p.role==="component"),files=readClosedPackageTarGz(await readFile(join(target,p.artifacts[0].path)),{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
			const ir=JSON.parse(files.get("metadata/binding-ir.json"));
			if(route==="ordinary")ordinary=ir;
			if(route==="reviewed")
			{assert.deepEqual(ir,ordinary);assert.deepEqual(JSON.parse(files.get("metadata/review.binding-ir.json")),ordinary);}
			else assert.ok(!files.has("metadata/review.binding-ir.json"));
			const identity=await author(route,repair?historical.review:ordinary),compiler=JSON.parse(files.get("metadata/compiler.json"));
			assert.deepEqual([identity.tree,identity.config,identity.hosts],[receipt.source.treeSha256,compiler.configurationSha256,sha256(files.get("metadata/host-imports.json"))]);
			assert.equal(compiler.sourceTreeSha256,identity.tree);assert.equal(compiler.reviewedSourceSha256,route==="reviewed"?sha256(canonicalJson(ordinary)):null);
			rows[route]={receipt: receiptSha256,identity,ir: sha256(files.get("metadata/binding-ir.json")),packages: receipt.packages.map(p=>({role: p.role,name: p.name,sha256: p.artifacts[0].sha256}))};
		}
		for(const route of ["ordinary","reviewed"])
		{
			const trace=JSON.parse(await readFile(join(original,route+".json")));
			assert.deepEqual(trace.executions,zendWorkerOutputs);assert.equal(trace.route,route);
			for(const [name,hash] of Object.entries(trace.sources)) assert.equal(hash,sources[fixture+name]);
			assert.deepEqual(trace.packages,["peer",route].map(r=>({route: r,receipt: rows[r].receipt,packages: rows[r].packages})));
			const execution=await exerciseZendWorkerPair({primary: join(uploads,route),peer: join(uploads,"peer"),load,candidate: cwd,host});
			rows[route].original=trace;rows[route].consumer=execution;
		}
		trials[pass]=rows;await save(join(control,pass+".json"),rows);
		if(repair)
		{
			const builds=await Promise.all(["peer","ordinary","reviewed"].map(async role=>JSON.parse(await readFile(join(env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES,role+".json")))));
			captures.push({pass,builds});console.log("Zend "+pass+" installed CLI build calls "+sha256(canonicalJson(builds)));
		}
		console.log(pass+": both Zend author routes and the independent peer passed before and after relocation");
	}finally
	{await rm(scratch,{recursive: true});}
}
assert.deepEqual(trials.first,trials.second);clean();
if(repair)checkZendWorkerBuilds(captures,trials.first);
await save(join(control,"comparison.json"),{candidate: product,verifier,sources,engine: {version: engine.version,integrity: engine.integrity},evidence: sha256(canonicalJson(trials.first)),...repair?{captures}:{}});
console.log("Zend worker clean builds, original clients and by-name offline deployments agree: "+sha256(canonicalJson(trials.first)));

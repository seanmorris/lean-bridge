/** @file Exercise the candidate's original native or wasm32 PHP test in two independent workspaces. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {cp,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {installedNullPositions} from "./lib/candidate-npm-contracts.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {scriptingNullAuthor} from "./lib/candidate-scripting-null-author.mjs";
import {phpNullBuildControl,checkPhpNullCapture} from "./lib/repaired-php-null-builds.mjs";

const [checkout,profile,destination,...extra]=process.argv.slice(2),repair=extra[0]==="--repair";assert.deepEqual(extra,repair?["--repair"]:[]);
assert.ok(checkout && destination && ["php-native","php-wasm"].includes(profile));const candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const wasm=profile==="php-wasm",file="tests/"+(wasm?"php-wasm-host-null":"php-host-null")+".test.mjs",title=wasm?"installed PHP-Wasm HostNull preserves all five positions in Node and Chromium":"installed native PHP HostNull preserves all five positions on both author routes";
const sources=[file,"tests/helpers/host-null-fixture.mjs","tests/helpers/host-null-php-report.mjs","tests/helpers/php-host-null-fixture.mjs","tests/fixtures/host-null-consumers/php.php","tests/helpers/brick-math.mjs","tests/helpers/copied-fixture-install.mjs","scripts/check-host-null-php-reports.mjs"];
sources.push(...wasm?["tests/helpers/type-corpus-php-wasm-install.mjs","tests/helpers/type-corpus-php-wasm-browser.mjs","scripts/bootstrap-php-wasm-ci.sh"]:["tests/helpers/type-corpus-php.mjs"]);
const fixture="tests/fixtures/onboarding/host-null/",inputs={};for(const n of ["HostNullDemo.lean","lakefile.toml","lean-toolchain","package.json"]) sources.push(fixture+n);
for(const p of sources)
{const b=git("show",candidate+":"+p);assert.deepEqual(await readFile(join(cwd,p)),b);inputs[p]=sha256(b);}
assert.ok(git("show",candidate+":"+file).includes(Buffer.from('test("'+title+'"')));
const {hostNullReviewedIr}=await load("tests/helpers/host-null-fixture.mjs"),review=hostNullReviewedIr(),reviewSha=sha256(canonicalJson(review));
assert.equal(reviewSha,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");
const positions=["parameter","result","field","callback-parameter","callback-result"];assert.deepEqual(installedNullPositions(review),positions);
const roots=new Set(),configs={},old=repair?await phpNullBuildControl(profile,inputs):null;
const hook=new URL("./observe-php-null-build.mjs",import.meta.url).href;
if(repair)
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-php-null-preflight-"));
	try
	{
		const {configure}=await scriptingNullAuthor(cwd,p=>git("show",candidate+":"+p)),{phpHostNullSettings}=await load("tests/helpers/php-host-null-fixture.mjs");
		for(const r of old.rows)
		{const {tree,cfg}=await configure(join(scratch,r.route),r.route==="ordinary-source"?"ordinary":"reviewed",{[profile]: phpHostNullSettings[wasm?"wasm":"native"]});
			assert.equal(tree,r.tree);configs[r.route]=cfg;}
		const env={...process.env,LEAN_BRIDGE_NULL_PROFILE: profile,LEAN_BRIDGE_PHP_NULL_CAPTURES: scratch};delete env[wasm?"LEAN_BRIDGE_PHP_WASM_HOST_NULL_TEST":"LEAN_BRIDGE_PHP_HOST_NULL_TEST"];
		const tap=execFileSync(process.execPath,["--import",hook,"--test","--test-reporter=tap",file],{cwd,env,encoding: "utf8"});
		assert.ok(tap.includes(" - "+title+" # SKIP"));assert.match(tap,/# pass 0\n# fail 0\n/u);
	}finally
	{await rm(scratch,{recursive: true});}
}
if(destination==="--preflight")
{console.log("Verified pinned "+profile+" author, callers and checker");process.exit(0);}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {assertHostNullPhpReport}=await load("tests/helpers/host-null-php-report.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const output=resolve(destination);await mkdir(output,{recursive: true});const records=[];
for(const pass of ["first","second"])
{
	const work=await mkdtemp(join(tmpdir(),"lb-candidate-php-null-")),handoff=join(work,"packages"),reportPath=join(work,"report.json"),runRoot=join(work,"instances"),files=join(output,pass);
	try
	{
		await mkdir(files);await mkdir(runRoot);await mkdir(handoff);
		const prefix=wasm?"LEAN_BRIDGE_PHP_WASM_HOST_NULL":"LEAN_BRIDGE_PHP_HOST_NULL",env={...process.env,TMPDIR: runRoot,LEAN_BRIDGE_HOST_NULL_PACKAGE_DIR: handoff,[prefix+"_REPORT"]: reportPath,[prefix+"_TEST"]: "1"};
		if(repair)Object.assign(env,{LEAN_BRIDGE_NULL_PROFILE: profile,LEAN_BRIDGE_PHP_NULL_CAPTURES: work});
		console.log(profile+" "+pass+": run both original installed callers");const proc=spawnSync(process.execPath,[...repair?["--import",hook]:[],"--test","--test-concurrency=1",file],{cwd,env,encoding: "utf8",maxBuffer: 8<<20,timeout: 2100000});
		process.stdout.write(proc.stdout??"");process.stderr.write(proc.stderr??"");assert.ifError(proc.error);assert.equal(proc.signal,null);assert.equal(proc.status,0);
		checkCorpusTap(proc.stdout,title);await writeFile(join(files,"run.tap"),proc.stdout,{flag: "wx"});
		const raw=await readFile(reportPath),report=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(report));
		const validation=await assertHostNullPhpReport(report,profile,handoff);assert.deepEqual(validation,{profile,routes: ["ordinary-source","reviewed-ir"],positions,executions: wasm?24:4,packagesVerified: true});
		const facts=[];for(const row of report.reports)
		{
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,row.path,"package-set-receipt.json")});
			assert.equal(row.receiptSha256,result.receiptSha256);assert.equal(row.sourceTreeSha256,receipt.source.treeSha256);assert.equal(receipt.profiles.length,1);
			assert.equal(receipt.profiles[0].bindingIrSha256,row.bindingIrSha256);assert.deepEqual(receipt.packages,row.packages);
			facts.push({route: row.path,tree: row.sourceTreeSha256,binding: row.bindingIrSha256,model: row.modelSha256,receipt: row.receiptSha256,packages: row.packages,profile: receipt.profiles[0]});
		}
		assert.notEqual(facts[0].tree,facts[1].tree);assert.notEqual(facts[0].binding,facts[1].binding);assert.notEqual(facts[0].receipt,facts[1].receipt);
		if(pass==="first") await cp(handoff,join(output,"packages"),{recursive: true,force: false,errorOnExist: true});else assert.deepEqual(facts,records[0].facts);
		const captures=[];if(repair)for(const [i,f] of facts.entries())
		{
			const c=JSON.parse(await readFile(join(work,f.route+".json")));checkPhpNullCapture(c,profile,f,configs[f.route],old.rows[i],roots);
			captures.push(c);console.log(profile+" "+pass+" "+f.route+" compiler "+sha256(canonicalJson(c)));
		}
		await writeFile(join(files,"report.json"),raw,{flag: "wx"});records.push({pass,facts,validation,report: sha256(raw),tap: sha256(proc.stdout),...repair?{captures}:{}});
		console.log(profile+" "+pass+" checked reports and releases: "+sha256(canonicalJson(records.at(-1))));
	}
	finally
	{await rm(work,{recursive: true});}
	await assert.rejects(lstat(work),{code: "ENOENT"});clean();
}
const outputBytes=canonicalJson({schemaVersion: 1,candidate,verifier,profile,inputs,reviewSha,records});
if(repair)assert.equal(roots.size,8);
await writeFile(join(output,"comparison.json"),outputBytes,{flag: "wx"});console.log(profile+" verified original HostNull comparison "+sha256(outputBytes));

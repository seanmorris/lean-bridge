/** @file Qualify an exact successor's native callback SDKs from two independent original test runs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,open,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {cRoutes,nativeCorpusSuites} from "./lib/candidate-c-family-corpus.mjs";
import {callbackMovePins} from "./lib/candidate-callback-sdk-verdict.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,suite,destination,productRevision,...extra]=process.argv.slice(2);
const candidate=productRevision??"626b0b4db7f6669e33599e392d447527f08a2cb6";
assert.ok(destination && !extra.length && Object.hasOwn(callbackMovePins,suite) && ["626b0b4db7f6669e33599e392d447527f08a2cb6","c601940973e36c37c08b118f29538180f435b2ae",workshopPackageProduct].includes(candidate),"Expected candidate checkout, callback suite, fresh output directory and optional pinned successor revision");
const cwd=await realpath(checkout),out=resolve(destination);
const git=(...args)=>execFileSync("git",["-C",cwd,...args],{encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git("rev-parse","HEAD"),candidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};
clean();
const [target,,flag,title]=nativeCorpusSuites[suite],envKey="LEAN_BRIDGE_"+target.toUpperCase()+"_"+flag;
const testFile="tests/"+suite+".test.mjs",testBytes=await readFile(join(cwd,testFile));
const reference=await readFile(new URL("../docs/evidence/candidate-226b7fe8/c-family-"+suite+".json",import.meta.url));
assert.equal(sha256(reference),callbackMovePins[suite]);
const expected=JSON.parse(reference);
assert.equal(sha256(testBytes),expected.test,"The installed test must match the original hosted test");
if(candidate===workshopPackageProduct)
{
	const fixture=suite.endsWith("structured-callables")?"structured-callable":"callable";
	const caller=target==="cpp"?await readFile(join(cwd,"tests/fixtures",fixture+"-consumers/cpp.cpp"))
		:Buffer.from((await import(pathToFileURL(join(cwd,"tests/helpers",fixture+"-c-consumer.mjs"))))[fixture==="callable"?"callableCConsumer":"structuredCallableCConsumer"]());
	for(const row of expected.rows)assert.equal(sha256(caller),row.caller);
	console.log(suite+" repaired test "+expected.test+" caller "+sha256(caller));
}
if(destination==="--check-inputs")process.exit(0);
const url=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
const rows=[],verifier=fileURLToPath(new URL("./check-candidate-callback-sdk-handoff.mjs",import.meta.url));
await mkdir(out);
for(const pass of ["first","second"])
{
	const dir=join(out,pass),scratch=await mkdtemp(join(tmpdir(),"successor-callbacks-"));
	await mkdir(dir);
	try
	{
		// Stage the test byte-for-byte. Only disable the build cache and retain the original handoff.
		const test=join(scratch,testFile),helpers=join(scratch,"tests/helpers"),src=join(scratch,"src");
		await mkdir(helpers,{recursive: true});await mkdir(join(src,"build"),{recursive: true});
		await copyFile(join(cwd,testFile),test);assert.deepEqual(await readFile(test),testBytes);
		for(const part of ["capsule","release"])await symlink(join(cwd,"src",part),join(src,part),"dir");
		await writeFile(join(src,"build/canonical-build.mjs"),[
			'import { buildCanonicalProject as build } from '+url("src/build/canonical-build.mjs")+';'
			, 'export const buildCanonicalProject = options => build({...options,cache:{policy:"off",directory:null}});'
		].join("\n"));
		for(const [,name] of testBytes.toString().matchAll(/from "\.\/helpers\/([a-z-]+\.mjs)"/gu))
			if(name!=="package-set.mjs")await symlink(join(cwd,"tests/helpers",name),join(helpers,name));
		const observer=JSON.stringify(new URL("./lib/candidate-handoff-observer.mjs",import.meta.url).href);
		await writeFile(join(helpers,"package-set.mjs"),[
			'import {copyPackageSetHandoff as copy,retainPackageSetEvidence as retain} from '+url("tests/helpers/package-set.mjs")+';'
			, 'import {observeJvmHandoff} from '+observer+';'
			, 'export async function copyPackageSetHandoff(source,dest){const r=await copy(source,dest);await observeJvmHandoff(source,dest,'+JSON.stringify(dir)+',retain);return r;}'
		].join("\n"));
		const report=join(dir,"report.json"),tap=join(dir,"run.tap"),log=await open(tap,"wx");
		console.log(suite,pass,"building and running both original installed tests");
		try
		{
			execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",test],
				{cwd,env: {...process.env,TMPDIR: scratch,[envKey+"_TEST"]: "1",[envKey+"_REPORT"]: report},stdio: ["ignore",log.fd,log.fd]});
		}
		catch(error)
		{
			console.error((await readFile(tap,"utf8")).slice(-8000));
			throw error;
		}
		finally
		{
			await log.close();
		}
		checkCorpusTap(await readFile(tap,"utf8"),title);
		const {reports}=JSON.parse(await readFile(report));
		assert.deepEqual(reports.map(r=>[r.profile,r.path]),cRoutes.map(route=>[target,route]));
		for(const r of reports)
		{
			const route=r.path,d=join(dir,route),handoff=join(d,"handoff"),receipt=await readFile(join(handoff,"package-set-receipt.json"));
			const old=expected.rows.find(x=>x.path===route);
			const modelBytes=await readFile(join(d,"model.json")),model=JSON.parse(modelBytes);
			assert.deepEqual([r.modelSha256,sha256(modelBytes),model.bindingIrSha256],[old.model,old.model,old.binding]);
			assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
			assert.deepEqual([r.receiptSha256,r.sourceTreeSha256,r.bindingIrSha256,r.checks],
				[sha256(receipt),old.sourceTree,old.binding,old.checks]);
			assert.ok(r.sourceRemovedBeforeInstallation && r.compilerFreePath && r.offlineInstall);
			assert.deepEqual(r.packages,JSON.parse(receipt).packages);
			const deployed=join(d,"deployment.json");
			execFileSync(process.execPath,[verifier,suite,route,"--repo-caller",handoff,r.receiptSha256,deployed],{stdio: "inherit"});
			const deployment=JSON.parse(await readFile(deployed));
			assert.equal(deployment.status,"passed");
			const row={
				route,receipt: r.receiptSha256,binding: r.bindingIrSha256
				, model: r.modelSha256,source: r.sourceTreeSha256
				, archive: r.packages[0].artifacts[0],caller: deployment.caller
				, runtime: r.packages[0].runtimeIdentity
				, checks: r.checks,stdout: deployment.trial.relocated.pkg.stdout
			};
			if(pass==="first")rows.push(row);
			else assert.deepEqual(row,rows.find(x=>x.route===route),"Independent package identities or installed results differ: "+route);
		}
		clean();
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
}
assert.equal(new Set(rows.map(x=>x.archive.sha256)).size,2);
const verifierRoot=fileURLToPath(new URL("..",import.meta.url));
const revision=execFileSync("git",["rev-parse","HEAD"],{cwd: verifierRoot,encoding: "utf8"}).trim();
const summary={
	schemaVersion: 1,candidate,verifier: revision,suite
	, verifierSourceSha256: sha256(await readFile(new URL(import.meta.url)))
	, testFile,testSha256: sha256(testBytes),passes: ["first","second"],rows
};
await writeFile(join(out,"comparison.json"),canonicalJson(summary),{flag: "wx"});
console.log(suite,"passed on both routes and both independent builds");

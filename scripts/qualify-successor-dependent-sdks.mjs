/** @file Run real C, C++ and Wasmtime clients twice per author, against a pinned, unmodified compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {configureLive} from "./lib/candidate-managed-dependent.mjs";
import {inspectLiveRoute,liveCallers,liveConfig,liveHarness,liveProduct,liveSdkTrees,liveTest as test,liveTitles} from "./lib/successor-dependent-sdks.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkDependentBuilds,dependentSdkControl} from "./lib/repaired-dependent-builds.mjs";

const [checkout,kit,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);
const repair=kit==="--repaired",product=repair?workshopPackageProduct:liveProduct,harness=repair?product:liveHarness;
const p=await realpath(checkout),h=repair?p:await realpath(kit),out=resolve(destination),preflight=destination==="--preflight",testFile="tests/managed-dependent-fin.test.mjs";
const control=repair?await dependentSdkControl():null;
process.chdir(p);const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=dir=>git(dir,"rev-parse","HEAD").toString().trim();
const verifier=head(fileURLToPath(new URL("..",import.meta.url))),load=f=>import(pathToFileURL(join(p,f)));
const pinned=["src","schema","config","package.json","package-lock.json","tests/fixtures","tests/helpers/managed-dependent-fin.mjs","tests/helpers/package-set.mjs"];
const clean=()=>{
	assert.equal(head(p),product);assert.equal(head(h),harness);
	assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);
	// Only the maintained test and its transitive inputs are used from the harness.
	assert.equal(git(h,"status","--porcelain","--untracked-files=no","--",...pinned,"tests/helpers",testFile).length,0);
};
clean();for(const path of pinned)assert.deepEqual(git(h,"rev-parse","HEAD:"+path),git(p,"rev-parse","HEAD:"+path));
const b=await readFile(join(h,testFile));assert.equal(sha256(b),test);assert.deepEqual(b,git(h,"show","HEAD:"+testFile));
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{dependentFinReviewedIr}=await load("tests/helpers/managed-dependent-fin.mjs");
for(const [host,digest] of Object.entries(liveCallers))assert.equal(sha256(git(p,"show","HEAD:tests/fixtures/dependent-fin-consumers/"+host+"."+(host==="cpp"?"cpp":"c"))),digest);
const rows=[],taps={},captures=[];if(!preflight)await mkdir(out);
for(const route of Object.keys(liveSdkTrees))
{
	const scratch=await mkdtemp(join(tmpdir(),"live-sdk-preflight-")),review=route==="reviewed",author=join(scratch,"author");
	try
	{
		await configureLive(p,author,review?"reviewed-ir":"ordinary-source",dependentFinReviewedIr(),liveConfig.targets);
		assert.equal((await inspectLeanProject(author)).sourceTreeSha256,liveSdkTrees[route]);
	}
	finally
	{await rm(scratch,{recursive: true});}
	if(preflight)continue;
	const dir=join(out,route),tap=await open(dir+".tap","wx"),flag="LEAN_BRIDGE_"+(review?"REVIEWED_":"")+"DEPENDENT_FIN";
	const cap=dir+"-builds";if(repair)await mkdir(cap);
	console.log("Dependent SDK",route,"started",test);
	try
	{
		const preload=repair?["--import",fileURLToPath(new URL("./observe-signature-build.mjs",import.meta.url))]:[];
		execFileSync(process.execPath,[...preload,"--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+liveTitles[route]+"$",join(h,testFile)],{cwd: p,env: {...process.env,...repair?{SIGNATURE_TEST: "managed-dependent-fin.test.mjs",SIGNATURE_CAPTURES: cap}:{},[flag+"_PROFILES"]: Object.keys(liveCallers).join(","),[flag+"_RECORDS"]: dir,[flag+"_REPORT"]: join(dir,"report.json")},stdio: ["ignore",tap.fd,tap.fd]});
	}
	catch(error)
	{console.error((await readFile(dir+".tap","utf8")).slice(-7500));throw error;}
	finally
	{await tap.close();}
	const observed=await inspectLiveRoute(dir,route);rows.push(...observed);taps[route]=sha256(await readFile(dir+".tap"));clean();
	if(repair)
	{
		assert.deepEqual((await readdir(cap)).sort(),["0.json","1.json"]);const builds=[];
		for(const i of [0,1])
		{const b=await readFile(join(cap,i+".json")),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));builds.push(v);}
		captures.push({route,builds});
	}
	console.log("Dependent SDK",route,"verified",sha256(canonicalJson(observed)));
}
if(preflight)console.log("Verified both independent author forms and all three original dependent Fin callers",liveSdkTrees);
else
{
	assert.equal(new Set(rows.flatMap(r=>r.roots.flatMap(Object.values))).size,8);
	const raw=canonicalJson({product,harness,verifier,test,taps,rows,...repair?{captures,captureHash: checkDependentBuilds(captures,rows,control)}:{}});await writeFile(join(out,"comparison.json"),raw,{flag: "wx"});console.log("Dependent SDK paired",sha256(raw));
}

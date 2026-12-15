/** @file Run the unchanged native and Wasmtime public suites on the repaired product, with two cold compiler calls per author. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,open,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {defaultsTrees,defaultsProfiles,defaultsSources,inspectDefaultsRoute} from "./lib/successor-native-defaults.mjs";
import {proofTrees,proofSources,inspectProofRoute,proofPositions} from "./lib/successor-proof-sdks.mjs";
import {signatureControl,checkSignatureCaptures} from "./lib/repaired-signature-builds.mjs";
const [checkout,family,dest,...more]=process.argv.slice(2);assert.ok(checkout&&dest&&!more.length);
const ref=await signatureControl(family),proof=family==="direct-proof-erasure",trees=proof?proofTrees:defaultsTrees,sources=proof?proofSources:defaultsSources;
const cwd=await realpath(checkout),pre=dest==="--preflight",out=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();process.chdir(cwd);
const verifier=execFileSync("git",["rev-parse","HEAD"],{cwd: fileURLToPath(new URL("..",import.meta.url)),encoding: "utf8"}).trim();
const load=f=>import(pathToFileURL(join(cwd,f)).href),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),factory=await load("tests/helpers/"+family+"-packages.mjs");
const prepare=proof?factory.prepareDirectProofErasureProject:factory.prepareOptionalParameterProject,inspect=proof?inspectProofRoute:inspectDefaultsRoute;
const tests={},taps={},rows=[],captures=[];if(!pre)await mkdir(out);
for(const kind of ["native","wit"])
{
	const test=family+"-"+kind+"-installed.test.mjs",path="tests/"+test;tests[kind]=sha256(await readFile(join(cwd,path)));assert.equal(tests[kind],ref.tests[kind]);
	assert.deepEqual(await readFile(join(cwd,path)),git("show","HEAD:"+path));const targets=defaultsProfiles(kind);
	for(const host of targets)
	{const f="tests/fixtures/"+family+"-consumers/"+host+"."+(host==="cpp"?"cpp":"c");assert.equal(sha256(await readFile(join(cwd,f))),sources[host]);}
	if(!pre)await mkdir(join(out,kind));
	for(const route of ["ordinary","reviewed"])
	{
		const author=await prepare(null,{route,profiles: targets});let config,review;
		try
		{
			assert.equal((await inspectLeanProject(author.projectRoot)).sourceTreeSha256,trees[kind][route]);config=sha256(await readFile(join(author.projectRoot,"lean-bridge.exports.json")));
			review=route==="reviewed"?sha256(await readFile(join(author.projectRoot,"api.binding-ir.json"))):null;
		}finally
		{await rm(author.directory,{recursive: true});}
		if(pre)continue;
		const folder=join(out,kind,route),captureDir=folder+"-builds",flag=(proof?"LEAN_BRIDGE_DIRECT_PROOF_":"LEAN_BRIDGE_OPTIONAL_PARAMETER_")+kind.toUpperCase();
		await mkdir(captureDir);const log=await open(folder+".tap","wx");
		try
		{
			const env={...process.env,[flag+"_TEST"]: "1",[flag+"_ROUTES"]: route,[flag+"_OUTPUT"]: folder,SIGNATURE_TEST: test,SIGNATURE_CAPTURES: captureDir};
			console.log(family,kind,route,"started",tests[kind]);
			execFileSync(process.execPath,["--import",fileURLToPath(new URL("./observe-signature-build.mjs",import.meta.url)),"--test","--test-reporter=tap","--test-concurrency=1",path],{cwd,env,stdio: ["ignore",log.fd,log.fd]});
		}catch(e)
		{console.error((await readFile(folder+".tap","utf8")).slice(-6500));throw e;}finally
		{await log.close();}
		const rr=await inspect(folder,kind,route,product);rows.push(...rr);taps[kind+"/"+route]=sha256(await readFile(folder+".tap"));
		assert.deepEqual((await readdir(captureDir)).sort(),["0.json","1.json"]);const builds=[];
		for(const n of [0,1])
		{const b=JSON.parse(await readFile(join(captureDir,n+".json")));assert.deepEqual([b.route,b.config,b.review],[route,config,review]);builds.push(b);}
		captures.push({kind,route,builds});clean();console.log(family,kind,route,"verified",sha256(canonicalJson({rows: rr,builds})));
	}
}
if(pre)console.log(family+" verified all four original author trees and all three public clients; no builds claimed");
else
{
	if(proof)proofPositions(rows,product);const captureHash=checkSignatureCaptures(captures,rows,ref);
	const bytes=canonicalJson({family,product,verifier,tests,taps,rows,captures,captureHash});await writeFile(join(out,"comparison.json"),bytes,{flag: "wx"});console.log(family+" paired "+sha256(bytes));
}

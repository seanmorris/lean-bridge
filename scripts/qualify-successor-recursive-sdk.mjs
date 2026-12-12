/** @file Build both recursive authors twice without cache, then run unchanged consumers using the stock SDK interfaces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,copyFile,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {inspectRecursiveSdk,recursiveRoutes,recursiveSdkFixture,recursiveSdkProduct} from "./lib/successor-recursive-sdk.mjs";
import {recursiveBuildRoots,recursiveSdkControl} from "./lib/repaired-recursive-sdk.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,destination,...rest]=process.argv.slice(2),repair=rest[0]==="--repair";
assert.ok(destination);assert.deepEqual(rest,repair?["--repair"]:[]);const product=repair?workshopPackageProduct:recursiveSdkProduct;
const cwd=await realpath(checkout),preflight=destination==="--preflight",verifierRoot=fileURLToPath(new URL("..",import.meta.url));
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args],{encoding: "utf8"}).trim(),load=p=>import(pathToFileURL(join(cwd,p)));
const clean=()=>{assert.equal(git(cwd,"rev-parse","HEAD"),product);assert.equal(git(cwd,"status","--porcelain","--untracked-files=no"),"");};
clean();assert.equal(cwd,process.cwd());const verifier=git(verifierRoot,"rev-parse","HEAD"),fixture=await recursiveSdkFixture();
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {nativeRecursiveCallableSource: source,nativeRecursiveCallableReviewedIr: review,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const out=resolve(destination),targets=["c","cpp"],all={},roots=[],captures=[],save=(p,data)=>writeFile(p,canonicalJson(data),{flag: "wx"});
const control=repair?await recursiveSdkControl():null;
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	all[pass]=[];if(!preflight)await mkdir(join(out,pass));
	for(const route of recursiveRoutes)
	{
		const author=await mkdtemp(join(tmpdir(),"lb-recursive-author-")),projectRoot=join(author,"project"),outputRoot=join(author,"release");
		const hand=join(out,pass,route),id=sha256(author);roots.push(id);
		let build;
		try
		{
			await cp(join(cwd,"tests/fixtures/onboarding/structured-callables"),projectRoot,{recursive: true});
			await writeFile(join(projectRoot,"Structured.lean"),await source());
			const cfg={schemaVersion: 1,modules: ["Structured"],targets: Object.fromEntries(targets.map(h=>[h,{name: "structured",version: "1.0.0"}])),...route==="ordinary-source"?{exports,arities}:{}};
			await save(join(projectRoot,"lean-bridge.exports.json"),cfg);
			if(route==="reviewed-ir")await save(join(projectRoot,"structured.binding-ir.json"),review());
			const tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256;assert.equal(tree,fixture.old.trees[route]);
			if(repair)assert.deepEqual(control.rows.filter(r=>r.path===route).map(r=>r.tree),[tree,tree]);
			if(preflight)
			{console.log("Recursive "+route+" original author and both callers verified");continue;}
			console.log("Recursive "+pass+" "+route+" building "+id);
			const options={projectRoot,outputRoot,targets,environment: nativeFixtureEnvironment(targets),cache: {policy: "off",directory: null}};
			const result=await buildCanonicalProject(options);
			if(repair)
			{
				assert.deepEqual([result.project,result.output,result.targets],[projectRoot,outputRoot,targets]);
				build={pass,route,author: sha256(await realpath(result.project)),output: sha256(await realpath(result.output)),tree,cache: options.cache,targets: result.targets,binding: result.bindingIrSha256,runtime: result.nativeRuntimeIdentity};
			}
			await retainPackageSetEvidence(outputRoot,hand);await copyFile(join(outputRoot,"native/component/model.json"),join(hand,"model.json"));
		}
		finally
		{await rm(author,{recursive: true,force: true});}
		const rows=await inspectRecursiveSdk(hand,hand,route,fixture,async (row,archive,caller)=>{
			const trial=await callbackSdkMove(row,archive,caller,{});await save(join(hand,row.profile+"-deployment.json"),trial);return trial;
		});
		for(const row of rows)console.log("Recursive "+pass+" "+route+" "+row.profile+" "+row.checks+" "+row.archive.sha256);
		if(repair)
		{
			const capture={...build,receipt: rows[0].receipt,archives: rows.map(r=>r.archive.sha256)};captures.push(capture);
			console.log("Recursive capture "+pass+" "+route+" "+sha256(canonicalJson(capture)));
		}
		all[pass].push(...rows);clean();
	}
}
if(!preflight)
{
	assert.equal(new Set(roots).size,4);assert.deepEqual(all.first,all.second);assert.equal(new Set(all.first.map(r=>r.archive.sha256)).size,4);
	const paired={product,verifier,roots,rows: all.first,...repair?{captures,rootHash: recursiveBuildRoots(captures,all.first)}:{}};
	await save(join(out,"comparison.json"),paired);console.log("Recursive paired "+sha256(canonicalJson(paired)));
}

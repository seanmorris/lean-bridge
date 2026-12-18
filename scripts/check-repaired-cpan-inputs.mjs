/** @file Stage the original CPAN tests and reconstruct their six Lean projects before allocating a hosted compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {stageObservedPackageTest} from "./lib/candidate-handoff-observer.mjs";
import {structuredPerlCaller} from "./lib/candidate-perl-structured.mjs";
import {repairedCpanInputs} from "./lib/repaired-cpan-inputs.mjs";
const [checkout,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length);const cwd=await realpath(checkout);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const scratch=await mkdtemp(join(tmpdir(),"lb-cpan-inputs-"));try
{
	for(const [slug,module,fixture] of [["callables","Callables","callable"],["collections","Collections","collection"],["structured-callables","Structured","structured-callable"]])
	{
		const suite="perl-"+slug,structured=module==="Structured",collection=module==="Collections",name=suite+".test.mjs";
		const dir=join(scratch,suite),stage=join(dir,"staged");await mkdir(stage,{recursive: true});
		const t=await stageObservedPackageTest(cwd,name,stage,dir),test=git("show","HEAD:tests/"+name);assert.deepEqual(await readFile(t),test);
		const env={...process.env};for(const k of ["CALLABLE","COLLECTION","STRUCTURED_CALLABLE"])delete env["LEAN_BRIDGE_PERL_"+k+"_TEST"];
		// Import the original and its staged helpers unarmed. These skipped install tests confer no evidence.
		execFileSync(process.execPath,["--test","--test-concurrency=1",t],{cwd,env});
		const tools=await load("tests/helpers/"+fixture+"-fixture.mjs"),callerPath="tests/fixtures/"+fixture+"-consumers/";
		const original=f=>git("show","HEAD:"+callerPath+f),caller=structured?structuredPerlCaller(original).caller:original("perl.pl"),trees=[];
		for(const route of ["ordinary-source","reviewed-ir"])
		{
			const project=join(dir,route);if(collection)await tools.writeCollectionProject(project);
			else await cp(join(cwd,"tests/fixtures/onboarding",slug),project,{recursive: true});
			const cfg={schemaVersion: 1,modules: [module],targets: {cpan: {module: "LeanBridge::"+module,version: "1.000"}}};
			if(route==="ordinary-source")
			{
				cfg.exports=structured?tools.structuredCallableExports():(collection?tools.collectionSignatures:tools.callableSignatures).map(s=>s.name);
				if(!collection)cfg.arities=structured?Object.fromEntries(Object.entries(tools.structuredCallableArities).filter(([n])=>cfg.exports.includes(n))):tools.callableArities;
			}
			else
			{
				const stem=structured?"structured":collection?"reviewed":"callables",ir=structured?tools.structuredCallableReviewedIr():collection?tools.collectionReviewedIr():tools.callableReviewedIr();
				await writeFile(join(project,stem+".binding-ir.json"),canonicalJson(ir),{flag: "wx"});
			}
			await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
			trees.push((await inspectLeanProject(project)).sourceTreeSha256);
		}
		console.log(suite+" repaired inputs "+repairedCpanInputs(suite,sha256(test),sha256(caller),trees));
	}
}finally
{await rm(scratch,{recursive: true});}

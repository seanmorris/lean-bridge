/** @file Run both author routes against the pinned compiler before any target backend or installer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdtemp,mkdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson} from "../src/capsule/node.mjs";
import {controlNames,inspectProofControl,moduleName,proofControlReview,proofHash,proofProduct} from "./lib/successor-proof-control.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,leanPath,dest,mode,...extra]=process.argv.slice(2);assert.ok(dest&&(!mode||mode==="--repair")&&!extra.length);
const product=mode?workshopPackageProduct:proofProduct;
const engineRoot=await realpath(checkout),leanPrefix=await realpath(leanPath),out=resolve(dest);
const git=(...args)=>execFileSync("git",["-C",engineRoot,...args],{encoding: "utf8"}).trim(),clean=()=>{assert.equal(git("rev-parse","HEAD"),product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};
clean();process.chdir(engineRoot);
const load=f=>import(pathToFileURL(join(engineRoot,f))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {prepareLakeEntryIntent}=await load("src/build/lake-entry-intent.mjs"),{resolveLakeBuildWorkspace}=await load("src/build/lake-build-workspace.mjs"),{elaborateLakeEntryModules}=await load("src/build/lake-entry-elaboration.mjs");
const compiler=execFileSync(join(leanPrefix,"bin/lean"),["--version"],{encoding: "utf8"}).trim();
assert.match(compiler,/version 4\.32\.2,.*f3b06c705e6c85f5314019d5d3baab0fec5b580c/u);
const routes={};
for(const route of ["ordinary","reviewed"])
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-proof-control-")),project=join(scratch,"project");
	try
	{
		await cp(join(engineRoot,"tests/fixtures/onboarding/direct-proof-erasure"),project,{recursive: true});
		const config={schemaVersion: 1,modules: [moduleName]};
		if(route==="ordinary")config.exports=controlNames;else await writeFile(join(project,"api.binding-ir.json"),canonicalJson(proofControlReview()),{flag: "wx"});
		await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		const intent=await prepareLakeEntryIntent({projectRoot: project}),entries=intent.document.modules;
		const workspace=await resolveLakeBuildWorkspace({snapshot: intent.lakeSnapshot,modules: entries.map(v=>v.module),leanPrefix});
		try
		{
			routes[route]=await elaborateLakeEntryModules({inventory: await inspectLeanProject(project),entries,workspace,leanPrefix,engineRoot,reviewedBindingIr: intent.document.reviewedBindingIr});
		}
		finally
		{await workspace.dispose();}
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}
const positions=inspectProofControl(routes);clean();await mkdir(out);
for(const [route,r] of Object.entries(routes))await writeFile(join(out,route+".json"),canonicalJson(r),{flag: "wx"});
console.log("Proof control",product,compiler);console.log("Proof control reports",proofHash(routes.ordinary),proofHash(routes.reviewed));
console.log("Compiler-only dispositions:",positions.length,"; installed calls: 0");

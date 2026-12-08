/** @file Extract ordinary Lean interfaces for independent review; this does not qualify any release or host. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {prepareNpmGapProject} from "./lib/candidate-npm-gap-projects.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout && dest && !rest.length);
const cwd=await realpath(checkout),output=resolve(dest);assert.equal(process.cwd(),cwd);
const git=(...a)=>execFileSync("git",a,{cwd,encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git("rev-parse","HEAD"),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
const load=p=>import(pathToFileURL(join(cwd,"src",p)).href);
const {inspectLeanProject}=await load("analyze/lean-project.mjs"),{elaboratedComponent}=await load("analyze/semantic-model.mjs");
const {openHostProjectSource}=await load("build/host-project-source.mjs"),{compileHostSources,threadedHostSource}=await load("build/host-elaboration.mjs");
const {processBuildRunner}=await load("build/process-runner.mjs");
const scratch=await mkdtemp(join(tmpdir(),"lb-npm-gap-ir-")),rows=[];
try
{
	await mkdir(output);
	for(const module of ["Pulls","Workshop","Gauge"])
	{
		const project=join(scratch,module),app=join(scratch,module+"-elab");await mkdir(app);
		const cfg=await prepareNpmGapProject(cwd,project,module);
		const inventory=await inspectLeanProject(project),component=elaboratedComponent(inventory.project);
		const source=await openHostProjectSource({project,inventory,component,targets: ["npm"]});
		try
		{
			const run=(command,args,dir=app,env=process.env)=>processBuildRunner.capture({command,args,cwd: dir,env});
			const ir=module==="Workshop"?threadedHostSource(source.projectContract,null,"javascript"):source.projectContract.ir;
			const {api,evidence}=await compileHostSources({...source,app,ir,run,target: "npm",environment: process.env});
			assert.equal(evidence.reviewedSourceSha256,null);
			assert.deepEqual(api.declarations.map(d=>d.source.declaration).sort(),cfg.exports.toSorted());
			if(module==="Pulls") assert.deepEqual(api.declarations.filter(d=>d.resultMode==="iterator").map(d=>d.source.declaration).sort(),cfg.iterators.map(i=>i.open).sort());
			if(module==="Workshop") assert.deepEqual(api.declarations.filter(d=>d.resultMode==="async-iterator").map(d=>d.source.declaration),["Workshop.openCursor"]);
			if(module==="Gauge")
			{
				const fields=api.types.find(t=>t.id==="lean:Gauge.Pair").fields;
				assert.deepEqual(fields.map(f=>f.name),["lead","sample","sequence","spare"]);assert.deepEqual(fields[0].type,fields[3].type);
			}
			await source.verify();const bytes=canonicalJson(api);await writeFile(join(output,module+".json"),bytes,{flag: "wx"});
			rows.push({module,sourceTree: inventory.sourceTreeSha256,binding: sha256(bytes),configuration: inventory.configurationRecord.sha256});
			console.log(module+" ordinary interface "+sha256(bytes));
		}
		finally
		{await source.dispose();}
	}
	clean();await writeFile(join(output,"manifest.json"),canonicalJson({schemaVersion: 1,candidate: corpusCandidate,verifier: process.env.GITHUB_SHA,scope: "ordinary-interfaces-for-review",rows}),{flag: "wx"});
}
finally
{await rm(scratch,{recursive: true});}

/** @file Authenticate the two route archives in sequence; the repaired gate also installs their public packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {scriptingNullAuthor,scriptingRoutes} from "./lib/candidate-scripting-null-author.mjs";
import {scriptingOrigin,scriptingNullProducer,repairedScriptingNullProducer,replayScriptingNullRoute} from "./lib/candidate-scripting-null-replay.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {reinstallScriptingNullClients} from "./lib/repaired-scripting-null-installs.mjs";
import {successorScriptingNullPositions} from "./lib/successor-scripting-null-positions.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const origin=successor?{verifier: repair?repairedScriptingNullProducer:scriptingNullProducer,run: Number(args[1]),job: Number(args[2])}:scriptingOrigin;
assert.ok([origin.run,origin.job].every(n=>Number.isSafeInteger(n) && n>0));
const [checkout,output,...other]=successor?args.slice(3):args;assert.ok(checkout && output && !other.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
if(output==="--preflight")
{await scriptingNullAuthor(cwd,blob);clean();console.log("Verified original sources for "+candidate);process.exit(0);}
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+origin.run),job=singleAttemptJob(api,run),list=api("runs/"+run.id+"/artifacts?per_page=100");
assert.deepEqual([job.id,list.total_count,list.artifacts.length],[origin.job,2,2]);const log=corpusApi("jobs/"+job.id+"/logs");
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const uploads={},rows=[];
for(const route of scriptingRoutes)
{
	const tag=repair?"repaired-scripting-host-null":successor?"unified-scripting-host-null":"scripting-host-null",suite="scripting-host-null-"+route;
	const lane={...origin,artifactProduct: candidate,host: "scripting",tag,only: suite,workflow: "candidate-scripting-host-null.yml",title: (repair?"Repaired":successor?"Stock package manager":"Installed")+" HostNull on two CPythons, MRI and four Perl ABIs",requireSuccess: true,maxMiB: 240};
	lane.setup=["Check out the independent verifier","Check out the original author and downstream applications","Verify source identities and install the release tools","Verify all target Perl configurations"];
	lane.execution="Rebuild the releases and run all source-free scripting hosts";lane.uploadStep="Retain the "+route+" scripting releases and installer traces";
	const found=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+lane.verifier);assert.equal(found.length,1);
	const a=api("artifacts/"+found[0].id);assert.equal(a.id,found[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	if(successor)
	{
		for(const k of ["name","size_in_bytes","digest","workflow_run"])assert.deepEqual(a[k],found[0][k]);
		assert.deepEqual([job.runner_group_name,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],["GitHub Actions",run.head_branch,run.repository.id,run.head_repository.id]);
	}
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};console.log(route+": authenticate original scripting upload "+a.id);
	rows.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
		const row=await replayScriptingNullRoute({root,route,cwd,blob,events,successor,repair});
		if(repair)row.fresh=reinstallScriptingNullClients(cwd,root,row);return row;
	}));
}
const [a,b]=rows;assert.deepEqual(a.inputs,b.inputs);assert.deepEqual(a.tools,b.tools);assert.equal(a.reviewSha,b.reviewSha);assert.equal(a.runtime,b.runtime);
assert.equal(a.builds[0].semantic,b.builds[0].semantic);for(const k of ["model","tree","binding","receipt"]) assert.notEqual(a.builds[0][k],b.builds[0][k]);
assert.equal(a.packages.perl.runtime.archive,b.packages.perl.runtime.archive);assert.notEqual(a.packages.perl.component.archive,b.packages.perl.component.archive);
for(const p of ["python","ruby"]) assert.notEqual(a.packages[p].archive,b.packages[p].archive);
clean();const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads};
const record={schemaVersion: 1,scope: repair?"repaired-stock-scripting-host-null":successor?"successor-stock-scripting-host-null":"scripting-host-null",candidate,verifier: origin.verifier,hosted,log: sha256(log),rows};
if(successor)assert.equal(successorScriptingNullPositions(record,repair).length,30);
const bytes=canonicalJson(record);
await writeFile(resolve(output),bytes,{flag: "wx"});console.log("Authenticated scripting HostNull releases: "+sha256(bytes));

/** @file Replay a single completed successor collection job; don't accept a frozen or sibling archive. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {successorInstalledFieldLane} from "./lib/candidate-installed-fields-origin.mjs";
import {replayInstalledFields} from "./lib/candidate-installed-fields-replay.mjs";
import {checkInstalledSuiteOrigin,installedArtifactName} from "./lib/candidate-installed-origin.mjs";
import {checkCollectionInputs} from "./lib/repaired-collection-inputs.mjs";
import {reinstallCollectionClient} from "./lib/repaired-collection-installs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const keepDeployment=args[0]==="--keep-deployment";
if(keepDeployment)args.shift();
const [host,runId,jobId,checkout,out,saved,...extra]=args;assert.ok(out&&!extra.length,"Expected [--repair] HOST RUN JOB CLEAN_CHECKOUT NEW_RECEIPT [ZIP]");
const lane=successorInstalledFieldLane(host,Number(runId),Number(jobId),repair);
if(keepDeployment)assert.ok(repair&&host==="dotnet");
const {artifactProduct: product,verifier,only: suite}=lane,cwd=await realpath(checkout),output=resolve(out),zip=saved&&await realpath(saved);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);clean();process.chdir(cwd);
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),page=api("runs/"+run.id+"/artifacts?per_page=100");
assert.deepEqual([page.total_count,page.artifacts.length],[1,1]);const [listed]=page.artifacts,a=api("artifacts/"+listed.id);
assert.equal(a.name,installedArtifactName(lane,suite));assert.equal(a.id,listed.id);checkInstalledSuiteOrigin(lane,suite,run,job,a);
assert.deepEqual([job.runner_group_name,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],["GitHub Actions",run.head_branch,run.repository.id,run.repository.id]);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
checkUploadEvent(events,a);assert.ok(events.some(e=>e.includes("Lean (version 4.32.2,")&&e.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const evidence=await replayInstalledFields(root,host,events,verifier,p=>git("show",product+":"+p),product);clean();
	const hosted={run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,conclusion: job.conclusion};
	const added={};
	if(repair)
	{
		added.inputs=checkCollectionInputs(host,{test: evidence.test,caller: evidence.caller,trees: evidence.routes.map(x=>x.sourceTree)});
		assert.deepEqual(events.filter(s=>s.startsWith(host+" repaired collection inputs ")),[host+" repaired collection inputs "+added.inputs]);
		added.named=[];
		for(const row of evidence.routes)added.named.push(await reinstallCollectionClient(host,row,join(root,"first",row.path),p=>git("show",product+":"+p),keepDeployment));
	}
	const compact=canonicalJson({scope: repair?"repaired-collection-fields-replay":"successor-installed-collection-fields",suite,product,verifier,hosted,log: sha256(log),...evidence,...added});
	await writeFile(output,compact,{flag: "wx"});console.log(suite+" installed replay: "+sha256(compact));
});

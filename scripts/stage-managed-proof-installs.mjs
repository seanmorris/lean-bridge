/** @file Authenticate one product and one successful proof suite in the paired run, then stage its public packages and callers. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {inspectManagedProofRoute,managedProofCallers,managedProofTest} from "./lib/managed-proof-acceptance.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [product,group,dest,saved,...extra]=process.argv.slice(2),repair=product===workshopPackageProduct,jvm=group==="jvm";
assert.ok((repair||product===successorNpmProduct)&&(jvm||group==="dotnet")&&dest&&!extra.length);
const verifier="3fdb4c840ce41227e7b4f0168beeb17b2eaa0ab5",runId=49060995977,jobId=repair?150912294689:150912294933,repo="seanmorris/lean-bridge",api=p=>JSON.parse(corpusApi(p)),one=xs=>{assert.equal(xs.length,1);return xs[0];};
const run=api("runs/"+runId);assert.deepEqual([run.id,run.head_sha,run.head_branch,run.path,run.repository.full_name,run.head_repository.full_name,run.event,run.run_attempt],
	[runId,verifier,"ci/vo1224-installed-managed-proof/"+verifier,".github/workflows/installed-managed-proof.yml",repo,repo,"create",1]);
const jobs=api("runs/"+runId+"/attempts/1/jobs?per_page=100");assert.deepEqual([jobs.total_count,jobs.jobs.length],[2,2]);const job=one(jobs.jobs.filter(j=>j.id===jobId));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.run_attempt,job.name,job.runner_group_name],[runId,verifier,"completed",1,"Managed proof signatures on "+product,"GitHub Actions"]);
assert.ok(["success","failure"].includes(job.conclusion)&&job.labels.includes("ubuntu-24.04"));
const setup="Match pinned authors and install managed toolchains",execution=jvm?"Build twice and install both Java and Kotlin proof APIs":"Build twice and install both C# proof APIs";
const upload=jvm?"Retain Java and Kotlin proof clients and exact packages":"Retain C# proof assemblies and exact packages";
let n=0;for(const name of ["Check out verifier","Check out immutable product",setup,execution,upload])
{const s=one(job.steps.filter(v=>v.name===name));assert.ok(s.number>n);n=s.number;assert.equal(s.conclusion,"success",name);}
const as=api("runs/"+runId+"/artifacts?per_page=100");assert.equal(as.total_count,as.artifacts.length);assert.ok(as.total_count>=1&&as.total_count<=4);
const name="managed-proof-"+group+"-"+product+"-"+verifier,a=api("artifacts/"+one(as.artifacts.filter(v=>v.name===name)).id);
assert.deepEqual([a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[name,false,runId,verifier,run.head_branch,run.repository.id,run.repository.id]);
assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);const hosted={run: runId,job: jobId,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const out=resolve(dest),scratch=await mkdtemp(join(dirname(out),".managed-proof-stage-"));
try
{
	await withBoundedCandidateArchive(a,saved&&resolve(saved),320,async root=>{
		assert.deepEqual((await readdir(root)).sort(),["comparison.json","ordinary","reviewed"]);const rows=[],order=[];
		for(const route of ["ordinary","reviewed"])
{
			const folder=join(root,route);assert.deepEqual((await readdir(folder)).sort(),["captures","records","run.tap"]);
			const r=await inspectManagedProofRoute(folder,group,route,product);rows.push(r);
			order.push("Managed proof "+group+" "+route+" started "+managedProofTest,"Managed proof "+group+" "+route+" verified "+sha256(canonicalJson(r)));
			const target=join(scratch,route),files=join(folder,"records");await mkdir(target);
			await cp(join(files,"handoff"),join(target,"handoff"),{recursive: true,force: false,errorOnExist: true});
			await cp(join(files,"report.json"),join(target,"report.json"),{force: false,errorOnExist: true});
			for(const profile of jvm?["java","kotlin"]:["dotnet"])
{
				const [ext,pin]=managedProofCallers[profile];assert.equal(sha256(await readFile(join(files,profile,"consumer."+ext))),pin);
				await cp(join(files,profile),join(target,profile),{recursive: true,force: false,errorOnExist: true});
}
}
		assert.equal(new Set(rows.flatMap(r=>r.builds.flatMap(b=>[b.author,b.output]))).size,8);
		const c={product,verifier,test: managedProofTest,group,rows},raw=await readFile(join(root,"comparison.json"));assert.equal(raw.toString(),canonicalJson(c));
		order.push("Managed proof "+group+" paired "+sha256(raw));assert.deepEqual(events.filter(e=>e.startsWith("Managed proof "+group+" ")),order);
		await writeFile(join(scratch,"producer.json"),canonicalJson({...c,hosted,comparison: sha256(raw)}),{flag: "wx"});
	});await mkdir(out);await rename(scratch,out);
}finally
{await rm(scratch,{recursive: true,force: true});}
console.log("Authenticated",group,product,"on",jobId,"upload",a.id);

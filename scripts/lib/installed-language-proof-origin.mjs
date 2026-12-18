/** @file Authenticate a single successful language suite, independently of the other suites in the job. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const languageProofVerifier="e2baba9d715f9580e728b512292718a4a1bd70f8",languageProofRun=49062915699;
const jobs={[successorNpmProduct]: 150918479760,[workshopPackageProduct]: 150918479875};
const names={python: "Verify the wheel on CPython 3.11 and 3.12",ruby: "Verify the RubyGems application",rust: "Verify the Cargo application"};
/**
 * Resolve the producer job and upload for a proof-erasure profile.
 *
 * @param product - Immutable product revision under test.
 * @param profile - Selected host and toolchain profile.
 * @param api - Read hosted metadata for the selected revision.
 */
export function languageProofOrigin(product,profile,api=corpusApi)
{
	assert.ok(Object.hasOwn(jobs,product)&&Object.hasOwn(names,profile));
	const job=jobs[product],run=languageProofRun,ref="ci/vo1224-installed-language-proof/"+languageProofVerifier,repo="seanmorris/lean-bridge";
	const get=p=>JSON.parse(api(p)),one=xs=>{assert.equal(xs.length,1);return xs[0];};
	const r=get("runs/"+run);
	assert.deepEqual([r.id,r.head_sha,r.head_branch,r.path,r.repository.full_name,r.head_repository.full_name,r.event,r.run_attempt],
		[run,languageProofVerifier,ref,".github/workflows/installed-language-proof.yml",repo,repo,"create",1]);
	const js=get("runs/"+run+"/attempts/1/jobs?per_page=100");assert.deepEqual([js.total_count,js.jobs.map(j=>j.id).sort()],[2,Object.values(jobs).sort()]);
	const j=one(js.jobs.filter(j=>j.id===job));assert.deepEqual([j.run_id,j.head_sha,j.status,j.run_attempt,j.name,j.runner_group_name],[run,languageProofVerifier,"completed",1,"Packaged language proof signatures on "+product,"GitHub Actions"]);
	assert.ok(["success","failure"].includes(j.conclusion)&&j.labels.includes("ubuntu-24.04"));
	let n=0;for(const step of ["Check out verifier","Check out immutable product","Match the original fixtures and install Lean",names[profile],"Retain the "+profile+" proof packages and installed clients"])
	{
		const s=one(j.steps.filter(s=>s.name===step));assert.ok(s.number>n);n=s.number;assert.equal(s.conclusion,"success",step);
	}
	const index=get("runs/"+run+"/artifacts?per_page=100"),name="language-proof-"+profile+"-"+product+"-"+languageProofVerifier;
	assert.equal(index.total_count,index.artifacts.length);assert.ok(index.total_count>=1&&index.total_count<=6);
	const a=get("artifacts/"+one(index.artifacts.filter(v=>v.name===name)).id);
	assert.deepEqual([a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
		[name,false,run,languageProofVerifier,ref,r.repository.id,r.repository.id]);
	assert.ok(Date.parse(j.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(j.completed_at));
	const log=api("jobs/"+job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);return {
		artifact: a
		, events: events.filter(s=>s.startsWith("Language proof "+profile+" "))
		, hosted: {run,job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)}};
}

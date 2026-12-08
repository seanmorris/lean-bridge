/** @file Authenticate one of the three independently uploaded native PHP suites. */
import assert from "node:assert/strict";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const phpOrigin={verifier: "85b12e9d9a68070ddf6fa33b10035d242ac7fd01",run: 48046144023,job: 147407711247};

/**
 * A sibling's successful comparison is not evidence for this suite.
 *
 * @param suite - Selected PHP suite.
 * @param run - Actions run.
 * @param job - Original job.
 * @param a - Current original artifact metadata.
 */
export function checkPhpOrigin(suite,run,job,a)
{
	assert.ok(["php-callables","php-compounds","php-structured-callables"].includes(suite)); const {verifier}=phpOrigin,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha],[phpOrigin.run,phpOrigin.job,verifier,verifier]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
	assert.deepEqual([run.path,run.event,run.head_branch],[".github/workflows/candidate-php-corpus.yml","create","ci/vo1224-php-corpus/"+verifier]);
	assert.deepEqual([job.run_id,run.run_attempt,job.run_attempt,job.name],[run.id,1,1,"Installed native PHP callbacks and compound values"]);
	assert.ok(job.labels.includes("ubuntu-24.04")); assert.deepEqual([run.status,job.status],["completed","completed"]);
	assert.ok(["success","failure"].includes(run.conclusion)); assert.equal(job.conclusion,run.conclusion);
	const step=name=>job.steps.filter(s=>s.name===name).map(s=>s.conclusion);
	for(const name of ["Check out the immutable candidate","Install pinned Lean and downstream PHP tools","Retain "+suite+" originals"]) assert.deepEqual(step(name),["success"]);
	assert.deepEqual(step("Build and execute the three original PHP suites twice"),[run.conclusion]);
	assert.equal(a.name,"candidate-"+suite+"-"+corpusCandidate+"-"+verifier);
	assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[run.id,verifier,false]); assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(Number.isSafeInteger(a.id) && a.id>0 && Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=180*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}

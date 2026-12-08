/** @file Bind one native upload to its own suite, candidate, verifier, attempt and terminal comparison. */
import assert from "node:assert/strict";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { nativeCorpusSuites } from "./candidate-c-family-corpus.mjs";

export const cFamilyOrigin={verifier: "8e267953ec7246f836a462921b2123f1d51b0209",run: 48035895691,job: 147372457548};
/**
 * A failure in a sibling suite is not success for this suite. A data upload
 * still requires this suite's own logged comparison and both original TAP passes.
 *
 * @param suite - Selected fixture.
 * @param run - Live Actions run record.
 * @param job - Live Actions job record.
 * @param a - Original suite upload.
 */
export function checkCFamilyOrigin(suite,run,job,a)
{
	assert.ok(Object.hasOwn(nativeCorpusSuites,suite)); const {verifier}=cFamilyOrigin;
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha],[cFamilyOrigin.run,cFamilyOrigin.job,verifier,verifier]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name],["seanmorris/lean-bridge","seanmorris/lean-bridge"]);
	assert.equal(run.path,".github/workflows/candidate-native-delivery.yml"); assert.equal(run.event,"create"); assert.equal(run.head_branch,"ci/vo1224-c-family/"+verifier);
	assert.deepEqual([job.run_id,job.run_attempt,run.run_attempt],[run.id,1,1]); assert.equal(job.name,"Installed C and C++ callback and compound corpus");
	assert.ok(job.labels.includes("ubuntu-24.04")); assert.deepEqual([job.status,run.status],["completed","completed"]);
	assert.ok(["failure","success"].includes(run.conclusion)); assert.equal(job.conclusion,run.conclusion);
	const step=name=>job.steps.filter(s=>s.name===name).map(s=>s.conclusion);
	for(const name of ["Check out the immutable PR candidate separately","Install the pinned producer toolchain","Retain "+suite+" package evidence"])
		assert.deepEqual(step(name),["success"]);
	assert.deepEqual(step("Build twice and replay with downstream tools only"),[run.conclusion]);
	assert.equal(a.name,"candidate-"+suite+"-"+corpusCandidate+"-"+verifier);
	assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[run.id,verifier,false]);
	assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u); assert.ok(Number.isSafeInteger(a.id) && a.id>0);
	const cap=suite==="native-compounds" ? 320 : 180;
	assert.ok(Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=cap*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}

/**
 * Mere upload success, a sibling hash or an echoed command cannot establish a comparison.
 *
 * @param log - Actual GitHub job log bytes.
 * @param suite - The original named fixture.
 * @param digest - Independently computed digest of the two-pass comparison.
 */
export function checkCFamilyComparisonLog(log,suite,digest)
{
	assert.ok(Object.hasOwn(nativeCorpusSuites,suite)); assert.match(digest,/^[0-9a-f]{64}$/u);
	const lines=log.toString().split(/\r?\n/u);
	const selected=lines.filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l) && l.slice(l.indexOf("Z ")+2).startsWith(suite+" checked: "));
	assert.equal(selected.length,1); assert.ok(selected[0].endsWith("Z "+suite+" checked: "+digest));
}

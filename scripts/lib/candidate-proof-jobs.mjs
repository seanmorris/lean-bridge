/** @file Authenticate one finished proof job independently of other jobs still running on the same candidate. */
import assert from "node:assert/strict";
import { stripVTControlCharacters } from "node:util";
import { directProofErasureHostedLanes,directProofErasureHostedRefusal,assertDirectProofErasureHostedSteps } from "../../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import { directProofErasureFocusedWorkflow } from "../../tests/helpers/direct-proof-erasure-matrix-receipt.mjs";
import { corpusCandidate,checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const candidateProofId=48010228804;

/**
 * Require the original named package test and a single complete, unskipped terminal TAP.
 *
 * @param bytes - Original uploaded TAP output.
 * @param lane - One of the ten named package lanes.
 * @param route - Actual authoring route.
 */
export function checkProofRouteTap(bytes,lane,route)
{
	assert.ok(directProofErasureHostedLanes.includes(lane)); assert.ok(["ordinary","reviewed"].includes(route));
	let part=(lane.checker==="php" ? "PHP" : lane.checker)+" packages reproduce and relocate";
	if(lane.checker==="language") part=lane.profile+" package reproduces and relocates";
	if(lane.checker==="managed") part+=" "+lane.group;
	if(lane.checker==="wit") part="WIT package reproduces and relocates";
	checkCorpusTap(bytes.toString(),"installed direct proof-erasure "+part+" "+route);
}
/**
 * Verify the candidate, workflow, dispatch, attempt, hosted runner and individual
 * successful job. This never implies the workflow as a whole succeeded.
 *
 * @param run - Fresh Actions run record.
 * @param job - Fresh Actions job record.
 * @param key - Refusal control or one of the ten package lanes.
 */
export function candidateProofJob(run,job,key)
{
	const repo="seanmorris/lean-bridge"; assert.equal(run.repository.full_name,repo); assert.equal(run.head_repository.full_name,repo);
	assert.equal(run.id,candidateProofId); assert.equal(run.path,directProofErasureFocusedWorkflow);
	assert.equal(run.head_sha,corpusCandidate); assert.equal(run.head_branch,"codex/vo1224-engine-inputs"); assert.equal(run.event,"workflow_dispatch");
	assert.equal(job.run_id,run.id); assert.equal(job.run_attempt,run.run_attempt); assert.equal(job.head_sha,run.head_sha);
	assert.equal(job.status,"completed"); assert.equal(job.conclusion,"success"); assert.ok(job.labels.includes("ubuntu-24.04"));
	const lane=directProofErasureHostedLanes.find(l=>l.key===key);
	if(key==="refusal")
	{
		assert.equal(job.name,directProofErasureHostedRefusal.jobName);
		assert.deepEqual(job.steps.filter(s=>s.name==="Prove fresh Lean erases closed proofs and refuses proof-valued APIs").map(s=>s.conclusion),["success"]);
	}
	else
	{
		assert.ok(lane); assert.equal(job.name,lane.job); assertDirectProofErasureHostedSteps(lane,Buffer.from(JSON.stringify(job)));
	}
	return {run: run.id,attempt: run.run_attempt,workflow: run.path,job: job.id,name: job.name,started: job.started_at,completed: job.completed_at};
}

/**
 * Select the terminal TAP, not the echoed workflow command or another test's name.
 *
 * @param bytes - Original hosted job log.
 */
export function proofControlTap(bytes)
{
	const lines=stripVTControlCharacters(bytes.toString()).split(/\r?\n/u).map(s=>s.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /u,""));
	const start=lines.indexOf("TAP version 13"); assert.ok(start>=0); assert.equal(start,lines.lastIndexOf("TAP version 13"));
	const end=lines.findIndex((s,i)=>i>start && /^# duration_ms [\d.]+$/u.test(s)); assert.ok(end>start);
	const tap=lines.slice(start,end+1).join("\n")+"\n"; checkCorpusTap(tap,directProofErasureHostedRefusal.testName);
	const compiler=lines.find(s=>s.includes("Lean (version 4.32.2") && s.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c"));
	assert.ok(compiler); return {tap,compiler: compiler.slice(compiler.indexOf("Lean (version"))};
}

/** @file Bind one owned-record package shard to the requested commit and Actions attempt. */
import assert from "node:assert/strict";
import { ownedCheckedRecordHostedLanes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import { ownedCheckedRecordNpmWorkflow } from "../../tests/helpers/owned-checked-record-npm-producer.mjs";

const repository = "seanmorris/lean-bridge";
export const languageCandidates = Object.freeze(["python","ruby","rust"]);
export const managedCandidates = Object.freeze(["dotnet","jvm","php"]);
const groups = [["native","perl"], languageCandidates, [...managedCandidates,"wit"]];
const groupFor = profile => profile === "wit" ? undefined : groups.find(group => group.includes(profile));
const archiveMiB = new Map([
	["javascript",128], ["php-wasm",128], ["wit",256], ["native",448], ["perl",224]
	, ...[...languageCandidates,...managedCandidates].map(p => [p,224])
]);

/**
 * Select the single lane job; a managed sweep is not a WIT-only dispatch.
 *
 * @param profile - Expected candidate lane.
 * @param list - Jobs on this specific attempt.
 * @param run - Original run for a multi-job candidate workflow.
 */
export function selectOwnedCandidateJob(profile, list, run)
{
	assert.ok(archiveMiB.has(profile), "Unknown candidate lane");
	assert.equal(list.total_count, list.jobs.length, "Incomplete job list");
	if(profile === "wit") assert.equal(list.total_count, 1, "Expected a WIT-only dispatch");
	const jobs = list.jobs.filter(job => job.name === ownedCheckedRecordHostedLanes[profile].job);
	assert.equal(jobs.length, 1, "Expected exactly one matching job");
	const group = groupFor(profile);
	if(group)
	{
		assert.deepEqual(list.jobs.map(j => j.name).toSorted(), group.map(p => ownedCheckedRecordHostedLanes[p].job).toSorted());
		for(const j of list.jobs)
		{
			assert.equal(j.run_id, run.id);
			assert.equal(j.run_attempt, run.run_attempt);
			assert.equal(j.head_sha, run.head_sha);
			assert.equal(j.status, "completed");
			assert.ok(["success","failure"].includes(j.conclusion), "Missing terminal sibling result");
		}
		assert.equal(jobs[0].conclusion, "success", "Selected job did not pass");
		assert.equal(list.jobs.some(j => j.conclusion === "failure") ? "failure" : "success", run.conclusion,
			"Only a sibling may account for a failed workflow");
	}
	return jobs[0].id;
}

/**
 * Refuse other commits, workflows, repositories and non-successful runs.
 *
 * @param profile - Expected candidate lane.
 * @param run - Original Actions run record.
 * @param id - Run ID requested by the operator.
 * @param commit - Full candidate commit requested by the operator.
 */
export function assertOwnedCandidateRun(profile, run, id, commit)
{
	assert.equal(String(run.id), id);
	assert.equal(run.head_sha, commit, "This run did not build the requested candidate");
	assert.ok(archiveMiB.has(profile), "Unknown candidate lane");
	assert.equal(run.path, profile === "javascript" ? ownedCheckedRecordNpmWorkflow : ownedCheckedRecordHostedLanes[profile].workflow);
	if(profile !== "javascript")
		assert.equal(run.event, "workflow_dispatch", "Expected an explicitly dispatched candidate");
	assert.equal(run.repository.full_name, repository);
	assert.equal(run.head_repository.full_name, repository);
	assert.equal(run.status, "completed", "Wait for the original run to finish");
	if(groupFor(profile)) assert.ok(["success", "failure"].includes(run.conclusion), "Ineligible matrix workflow");
	else assert.equal(run.conclusion, "success", "A failed producer cannot qualify this candidate");
}

/**
 * Refuse stale attempts even when a rerun kept the same commit and artifact name.
 *
 * @param profile - Expected candidate lane.
 * @param run - Verified original run record.
 * @param job - Job selected from that attempt.
 * @param artifact - Metadata for the original uploaded archive.
 */
export function assertOwnedCandidateArtifact(profile, run, job, artifact)
{
	assert.ok(archiveMiB.has(profile), "Unknown candidate lane");
	const lane = ownedCheckedRecordHostedLanes[profile];
	assert.equal(job.name, lane.job);
	assert.equal(job.run_id, run.id);
	assert.equal(job.run_attempt, run.run_attempt);
	assert.equal(job.head_sha, run.head_sha);
	assert.equal(job.conclusion, "success");
	assert.equal(artifact.name, lane.prefix + "-" + run.head_sha);
	assert.equal(artifact.expired, false);
	assert.equal(artifact.workflow_run.id, run.id);
	assert.equal(artifact.workflow_run.head_sha, run.head_sha);
	const created = Date.parse(artifact.created_at);
	assert.ok(Date.parse(job.started_at) <= created && created <= Date.parse(job.completed_at)
		, "Artifact is not from this job attempt");
	assert.ok(Number.isSafeInteger(artifact.size_in_bytes) && artifact.size_in_bytes > 0);
	assert.ok(artifact.size_in_bytes <= archiveMiB.get(profile) * 1024 ** 2, "Inspect unexpected candidate shard size before downloading");
}

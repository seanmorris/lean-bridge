/** @file Verify paired job provenance and reject incomplete consumer matrices. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertOwnedCandidateArtifact, assertOwnedCandidateRun, selectOwnedCandidateJob } from "../../scripts/lib/owned-candidate-origin.mjs";
import { checkNativePerlCandidateReport } from "../../scripts/lib/native-perl-candidate.mjs";
import { ownedCheckedRecordHostedLanes as lanes, ownedCheckedRecordHostedRoutes as routes } from "./owned-checked-record-hosted-contracts.mjs";

const sha = "f".repeat(40), repo = {full_name: "seanmorris/lean-bridge"};
const run = {
	id: 12, run_attempt: 2, head_sha: sha, repository: repo, head_repository: repo
	, path: lanes.perl.workflow, event: "workflow_dispatch", status: "completed"
	, conclusion: "success"
};
const jobs = ["native", "perl"].map((p, i) => ({
	id: 40+i, name: lanes[p].job, run_id: 12, run_attempt: 2, head_sha: sha
	, status: "completed", conclusion: "success"
	, started_at: "2026-01-01T00:00:00Z", completed_at: "2026-01-01T01:00:00Z"
}));
const list = rows => ({total_count: rows.length, jobs: rows});

for(const [i, profile] of ["native", "perl"].entries())
{
	const sibling = 1-i;
	test(profile + " requires its own successful job and original bounded upload", () => {
		assertOwnedCandidateRun(profile,run,"12",sha);
		assert.throws(() => assertOwnedCandidateRun(profile,{...run,event: "schedule"},"12",sha));
		assert.throws(() => assertOwnedCandidateRun(profile,{...run,conclusion: "cancelled"},"12",sha));
		assert.equal(selectOwnedCandidateJob(profile,list(jobs),run),jobs[i].id);
		const artifact = {
			name: lanes[profile].prefix + "-" + sha, expired: false
			, created_at: jobs[i].completed_at, workflow_run: {id: 12, head_sha: sha}
			, size_in_bytes: profile === "native" ? 432092710 : 217785604
		};
		assertOwnedCandidateArtifact(profile,run,jobs[i],artifact);
		assert.throws(() => assertOwnedCandidateArtifact(profile,run,jobs[sibling],artifact));
		assert.throws(() => assertOwnedCandidateArtifact(profile,run,jobs[i],{...artifact,size_in_bytes: (profile === "native" ? 448 : 224)*1024**2+1}));
	});
	test(profile + " cannot inherit its sibling's success or claim credit from another attempt", () => {
		const failed = {...run,conclusion: "failure"};
		const oneRed = jobs.map((j,n) => n === sibling ? {...j,conclusion: "failure"} : j);
		assertOwnedCandidateRun(profile,failed,"12",sha);
		assert.equal(selectOwnedCandidateJob(profile,list(oneRed),failed),jobs[i].id);
		assert.throws(() => selectOwnedCandidateJob(profile,list(oneRed),run));
		assert.throws(() => selectOwnedCandidateJob(profile,list(jobs),failed));
		assert.throws(() => selectOwnedCandidateJob(profile,list([jobs[i],jobs[i]]),run));
		assert.throws(() => selectOwnedCandidateJob(profile,list([jobs[i]]),run));
		assert.throws(() => selectOwnedCandidateJob(profile,list(jobs.map(j => ({...j,run_attempt: 1}))),run));
		assert.throws(() => selectOwnedCandidateJob(profile,list(jobs.map((j,n) => n === i ? {...j,conclusion: "failure"} : j)),failed));
	});
}

test("C/C++ relocation and sanitized execution must agree with the first installed run", () => {
	const rows = routes.map(route => ({route,checks: {c: 25, cpp: 12}}));
	const reports = rows.map(({route,checks}) => {
		const relocated = {};
		for(const lang of ["c", "cpp"])
		{
			const short = route.endsWith("-result-only");
			const stdout = "owned-checked-record-"+(short ? "result-only-" : "")+lang+":"+checks[lang]+"\n";
			relocated[lang] = {stdout, sanitizer: !short && lang === "cpp" ? {coldStdout: "cold\n",stdout} : null};
		}
		return {route, relocated};
	});
	checkNativePerlCandidateReport("native",{reports},rows);
	const bad = structuredClone(reports);
	bad[0].relocated.cpp.sanitizer.stdout = "cold\n";
	assert.throws(() => checkNativePerlCandidateReport("native",{reports: bad},rows));
	reports[2].relocated.c.stdout = "owned-checked-record-c:1\n";
	assert.throws(() => checkNativePerlCandidateReport("native",{reports},rows));
});

test("Perl requires both install modes for each named ABI in every route", () => {
	const keys = ["5.36.3","5.38.2"].flatMap(v => ["threaded","unthreaded"].flatMap(f =>
		["build-xs","prebuilt-only"].map(m => "/portable/root/.toolchains/perl/"+v+"-"+f+"/bin/perl/"+m)));
	const rows = routes.map(route => ({route, checks: Object.fromEntries(keys.map(k => [k,9]))}));
	const reports = rows.map(({route}) => ({route}));
	checkNativePerlCandidateReport("perl",{reports},rows);
	delete rows[1].checks[keys[0]];
	assert.throws(() => checkNativePerlCandidateReport("perl",{reports},rows));
	rows[1].checks[keys[0].replace("5.36.3","5.40.0")] = 9;
	assert.throws(() => checkNativePerlCandidateReport("perl",{reports},rows));
});

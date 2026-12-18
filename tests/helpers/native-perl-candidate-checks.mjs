/** @file Verify paired job provenance and reject incomplete consumer matrices. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertOwnedCandidateArtifact, assertOwnedCandidateRun, selectOwnedCandidateJob } from "../../scripts/lib/owned-candidate-origin.mjs";
import { checkNativePerlCandidateReport, perlCandidateChecks } from "../../scripts/lib/native-perl-candidate.mjs";
import { assertCompileSteps, compareOwnedBuilds } from "../../scripts/lib/owned-clean-build-comparison.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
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

test("clean build comparison binds the native Lean and per-ABI XS compiler log to every route", () => {
	const abis = ["5.36.3-threaded","5.36.3-unthreaded","5.38.2-threaded","5.38.2-unthreaded"];
	const native = routes.map(route => "# "+route+": Compiling checked native Lean exports");
	const xs = routes.flatMap(route => abis.map(abi => "# "+route+": Compiling XS for /work/.toolchains/perl/"+abi+"/bin/perl"));
	const check = (lane, lines) => {
		const log = Buffer.from(lines.join("\n"));
		assertCompileSteps(lane,log,sha256(log));
	};
	check("native",native);
	check("perl",[...native,...xs]);
	assert.throws(() => check("native",native.slice(1)), /Expected one compilation/u);
	assert.throws(() => check("perl",[...native,...xs.slice(1)]), /XS compilation/u);
	assert.throws(() => check("perl",[...native,...xs,xs[0]]), /XS compilation/u);
});

test("compare counts by Perl ABI and mode without making the runner path part of the result", () => {
	const make = (root,n) => {
		const checks = {};
		for(const v of ["5.36.3","5.38.2"]) for(const f of ["threaded","unthreaded"])
			for(const m of ["build-xs","prebuilt-only"]) checks[root+"/.toolchains/perl/"+v+"-"+f+"/bin/perl/"+m] = n;
		return {route: routes[0], checks};
	};
	assert.deepEqual(perlCandidateChecks(make("/a",3)),perlCandidateChecks(make("/b",3)));
	assert.notDeepEqual(perlCandidateChecks(make("/a",3)),perlCandidateChecks(make("/a",2)));
	const duplicate = make("/a",3);
	duplicate.checks["/b/.toolchains/perl/5.36.3-threaded/bin/perl/build-xs"] = 3;
	assert.throws(() => perlCandidateChecks(duplicate));
});

test("do not cross-credit paired jobs or overlook a changed second package in one route", () => {
	const make = (profile,id) => {
		const source = {runId: id, jobId: id+2, runner: "host-"+id, artifactId: id+4};
		const entries = routes.map(route => {
			const archives = ["component","runtime"].map(path => ({path,bytes: 2,sha256: "c".repeat(64)}));
			return {route,receiptSha256: "b".repeat(64),archives,checks: {c: 14,cpp: 3}};
		});
		return {profile,candidate: sha,source,routes: entries};
	};
	const first = make("native",1), second = make("native",2);
	assert.throws(() => compareOwnedBuilds(first,make("perl",2)), /different profiles/u);
	const matched = compareOwnedBuilds(first,second);
	assert.equal(matched.scope,"native-owned-checked-records-clean-builds");
	assert.equal(matched.status,"identical");
	second.routes[3].archives[1].sha256 = "d".repeat(64);
	const drift = compareOwnedBuilds(first,second);
	assert.equal(drift.status,"different");
	assert.deepEqual(drift.routes[3].differences,["archives"]);
	assert.deepEqual(drift.routes[3].baseline.archives,first.routes[3].archives);
});

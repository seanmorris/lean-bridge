/** @file Compare scheduling candidates against the same complete Actions run. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { partitionCorpus } from "./lib/consumer-partition.mjs";

const root = process.argv[2];
const load = file => JSON.parse(readFileSync(join(root, file), "utf8"));
const run = load("run.json"), data = load("jobs.json");
assert.equal(run.status, "completed");
assert.match(run.head_sha, /^[0-9a-f]{40}$/u);
assert.equal(data.total_count, data.jobs.length);
const time = value => Date.parse(value) / 1000;
const jobs = data.jobs.filter(job => job.conclusion !== "skipped");
for(const job of jobs)
{
	assert.equal(job.run_id, run.id);
	assert.equal(job.run_attempt, run.run_attempt);
	assert.ok(time(job.completed_at) >= time(job.started_at) && time(job.started_at) >= time(job.created_at));
}
const workflow = execFileSync("git", ["show", run.head_sha + ":.github/workflows/consumer-matrix.yml"], { encoding: "utf8" });
const one = (list, predicate) => {
	const found = list.filter(predicate);
	assert.equal(found.length, 1, String(predicate));
	return found[0];
};
const find = name => one(jobs, job => job.name === name);
const end = job => time(job.completed_at);
const duration = job => end(job) - time(job.started_at);
const candidates = [
	["python", "native", 1], ["c-family", "native", 0], ["ruby", "managed", 2]
].map(([profile, family, index]) => {
	const job = find((family === "managed" ? "Managed" : "Native") + " consumer (" + profile + ")");
	const step = one(job.steps, s => s.name.startsWith("Compare ") && s.conclusion !== "skipped");
	const setup = time(one(job.steps, s => /^(Install every package|Restore packages) and execute real Lean$/u.test(s.name)).started_at) - time(job.started_at);
	const directory = join(root, "timings", `command-timings-${family}-consumers-${index}-${run.run_attempt}`);
	const blocks = readdirSync(directory).map(file =>
		readFileSync(join(directory, file), "utf8").trim().split("\n").map(line => JSON.parse(line)));
	const rows = one(blocks, block => block.every(row => row.start >= time(step.started_at) - 2 && row.start <= time(step.completed_at) + 2));
	const source = workflow.split("      - name: " + step.name + "\n")[1].split("        run: |\n")[1].split("\n        shell:")[0];
	const lines = source.split("\n").map(line => line.slice(10));
	const moved = partitionCorpus(lines, profile, "extra");
	assert.equal(new Set(rows.map(row => row.line)).size, rows.length);
	for(const row of rows)
	{
		assert.ok(Number.isFinite(row.elapsedMs) && row.elapsedMs >= 0);
		assert.match(lines[row.line - 1], /(?:node --test|npm run |bash scripts\/run-)/u);
	}
	assert.ok(Math.abs(duration(step) - rows.reduce((n, row) => n + row.elapsedMs / 1000, 0)) < 60, step.name);
	const selected = rows.filter(row => moved[row.line - 1]);
	const seconds = selected.reduce((n, row) => n + row.elapsedMs / 1000, 0);
	assert.ok(seconds > 0 && seconds < duration(step));
	return { profile, job, setup, seconds, tail: end(job) - end(step), commands: selected.length, total: rows.length };
});

// Replay all observed starts, including delays in the shared queue. Put new
// runners behind that wave, on the next released slots. Keep the measured
// dispatch delays and runtimes of both downstream joins, even on failed runs.
const optional = find("Reconcile optional-parameter package matrix");
const summary = find("Publish consumer support summary");
const wave = jobs.filter(job => job.created_at === candidates[0].job.created_at);
const lastStart = Math.max(...wave.map(job => time(job.started_at)));
const slots = jobs.filter(job => time(job.started_at) <= lastStart && time(job.completed_at) > lastStart)
	.map(job => time(job.completed_at)).sort((a, b) => a - b);
const required = jobs.filter(job => job !== optional && job !== summary);
const dependencies = required.filter(job => /^(Native consumer |Managed consumer |Perl \/|Node and browser npm consumers$|PHP-Wasm$|WIT and WASI Component Model$|Finalize WIT and WASI)/u.test(job.name));
const latest = (list, get) => Math.max(...list.map(get));
const optionalDelay = end(optional) - latest(dependencies, end);
const summaryDelay = end(summary) - Math.max(end(optional), latest(required, end));
assert.ok(optionalDelay >= duration(optional) && summaryDelay >= duration(summary));
const runnerSeconds = jobs.reduce((total, job) => total + duration(job), 0);
const minutes = seconds => Number((seconds / 60).toFixed(2));
const scenarios = [];
for(let mask = 0; mask < 8; ++mask)
{
	const split = candidates.filter((_, index) => mask & (1 << index));
	const finish = new Map(required.map(job => [job, end(job)]));
	let extra = 0;
	for(const [i, { job, setup, seconds, tail }] of split.entries())
	{
		const main = end(job) - seconds;
		const sibling = slots[i] + 2 + setup + seconds;
		const wait = Math.max(0, sibling - (main - tail));
		extra += setup + wait;
		finish.set(job, main + wait);
	}
	const completion = Math.max(latest(required, job => finish.get(job)),
		latest(dependencies, job => finish.get(job)) + optionalDelay) + summaryDelay;
	scenarios.push({
		split: split.map(c => c.profile)
		, wallMinutes: minutes(completion - time(run.created_at))
		, runnerMinutes: minutes(runnerSeconds + extra)
	});
}
console.log(JSON.stringify({
	run: run.id
	, conclusion: run.conclusion
	, revision: run.head_sha
	, jobs: jobs.length
	, maxQueueMinutes: minutes(lastStart - time(wave[0].created_at))
	, candidates: candidates.map(({ profile, setup, seconds, commands, total }) =>
		({ profile, setupMinutes: minutes(setup), movedMinutes: minutes(seconds), commands, total }))
	, scenarios: scenarios.sort((a, b) => a.wallMinutes - b.wallMinutes || a.runnerMinutes - b.runnerMinutes)
}, null, 2));

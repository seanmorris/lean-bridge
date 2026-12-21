/** @file Import only the measured portions of successful GitHub benchmark runs. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluateConsumerResults, readConsumerSupport } from '../src/adoption/consumer-support.mjs';
import { benchmarkGuide } from '../site/benchmark-results.mjs';

const repository = 'seanmorris/lean-bridge';
const [perf, ...consumers] = process.argv.slice(2);
assert(consumers.length === 3 && new Set(consumers).size === 3, 'Supply a performance run and three different consumer runs');
const api = path => execFileSync('gh', ['api', 'repos/' + repository + '/actions/' + path], { maxBuffer: 4_194_304 });
const directory = await mkdtemp(join(tmpdir(), 'bridge-timings-'));

/**
 * Resolve a successful workflow run to a small set of authenticated JSON reports.
 *
 * @param id - Workflow run number.
 * @param workflow - Expected workflow file stem.
 */
async function openRun(id, workflow)
{
	assert(/^\d+$/.test(id));
	const run = JSON.parse(api('runs/' + id));
	assert.equal(run.repository.full_name, repository);
	assert.equal(run.head_repository.full_name, repository);
	assert.equal(run.path, '.github/workflows/' + workflow + '.yml');
	assert.equal(run.conclusion, 'success');
	const files = JSON.parse(api('runs/' + id + '/artifacts?per_page=100')).artifacts;
	const sources = [];
	const info = { run: run.id, attempt: run.run_attempt, head: run.head_sha, date: run.created_at, sources };
	const read = async prefix => {
		const matches = files.filter(a => a.name.startsWith(prefix) && !a.expired);
		assert.equal(matches.length, 1, 'Expected one current ' + prefix + ' archive');
		const [file] = matches;
		assert.equal(file.workflow_run.id, run.id);
		const bytes = api('artifacts/' + file.id + '/zip');
		assert.equal('sha256:' + createHash('sha256').update(bytes).digest('hex'), file.digest);
		sources.push({ id: file.id, sha256: file.digest.slice(7) });
		const zip = join(directory, file.id + '.zip');
		await writeFile(zip, bytes);
		const json = name => JSON.parse(execFileSync('unzip', ['-p', zip, name + '.json']));
		return { json, name: file.name };
	};
	return { info, read };
}

/**
 * A PR's tested merge revision can differ from the branch head.
 *
 * @param id - GitHub Actions job group with a complete installed-package report.
 */
async function consumerRun(id)
{
	const { info, read } = await openRun(id, 'consumer-matrix');
	const { name, json } = await read('consumer-support-report-');
	const report = json('report');
	assert(report.complete && report.result === 'passed');
	assert.match(report.revision, /^[0-9a-f]{40}$/);
	assert.equal(name, 'consumer-support-report-' + report.revision);
	const contract = await readConsumerSupport();
	const validated = evaluateConsumerResults({ contract, results: report.consumers });
	assert.equal(validated.result, 'passed');
	const calls = Object.fromEntries(validated.consumers.map(row => {
		assert(row.packageInstallation && row.realLeanExecution);
		const { operation, timingMode, iterations, durationNanoseconds, environment, scope } = row.performance;
		return [row.consumer, { operation, timingMode, iterations, durationNanoseconds, environment, scope }];
	}));
	return { ...info, revision: report.revision, calls };
}

/**
 * Keep startup, operation, and memory measurements separate.
 *
 * @param id - GitHub Actions job group containing the three measured suites.
 */
async function performanceRun(id)
{
	const { info, read } = await openRun(id, 'performance');
	const part = async key => {
		const prefix = 'performance-ci-part-' + key + '-';
		const { name, json } = await read(prefix);
		const job = json('job-' + key);
		assert(job.id === key && job.accepted && job.exitCode === 0);
		const suite = json(key);
		for(const row of suite.runs ?? [suite])
		{
			assert(row.correctness.accepted && !row.source.dirty);
			assert.match(row.source.commit, /^[0-9a-f]{40}$/);
			assert.equal(name, prefix + row.source.commit + '-' + info.attempt);
			info.revision ??= row.source.commit;
			assert.equal(info.revision, row.source.commit);
		}
		return suite;
	};
	const overhead = await part('overhead');
	const scaling = await part('scaling');
	const spatial = await part('spatial');
	const metrics = ops => Object.fromEntries(Object.entries(ops)
		.map(([key, { samples, medianNs, p95Ns }]) => [key, { samples, medianNs, p95Ns }]));
	const libraries = scaling.runs.filter(r => ['lazy', 'isolated'].includes(r.profile)).map(r => ({
		count: r.graph.libraryCount, profile: r.profile, bytes: r.bytes.totalBytes
		, memory: r.memory.phaseSnapshots.find(s => /^after-(isolated-)?first-native-call$/.test(s.phase)).wasmMemoryBytes
		, factoryNs: r.phases.moduleFactory.medianNs
		, loadNs: r.phases.libraryLoad.medianNs
		, firstNs: r.phases.firstNativeCall.medianNs
	}));
	const workload = spatial.runs.find(r => r.profile === 'lazy');
	return {
		...info
		, environment: overhead.environment
		, operations: metrics(overhead.operations)
		, method: overhead.method, libraries, workload: workload.workload
		, spatial: metrics(workload.timing.operations)
	};
}

try
{
	const runs = [];
	for(const id of consumers) runs.push(await consumerRun(id));
	runs.sort((a, b) => b.date.localeCompare(a.date));
	const data = { runs, performance: await performanceRun(perf) };
	const markdown = benchmarkGuide(data);
	await writeFile(new URL('../docs/evidence/benchmark-runs.json', import.meta.url), JSON.stringify(data, null, 2) + '\n');
	await writeFile(new URL('../docs/concepts/benchmarks.md', import.meta.url), markdown);
} finally
{
	await rm(directory, { recursive: true });
}

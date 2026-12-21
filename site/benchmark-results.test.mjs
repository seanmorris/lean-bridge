/** @file Check the published tables offline, including measurement boundaries. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { benchmarkGuide } from './benchmark-results.mjs';
import evidence from '../docs/evidence/benchmark-runs.json' with { type: 'json' };

test('published measurements reproduce from the retained consumer and performance results', async () => {
	const article = await readFile('docs/concepts/benchmarks.md', 'utf8');
	assert.equal(benchmarkGuide(evidence), article);
	assert.equal(new Set(evidence.runs.map(r => r.run)).size, 3);
	const warm = article.split('## Other workloads')[0];
	assert.doesNotMatch(warm, /Perl|WIT\/WASI/);
	for(const { sources } of [...evidence.runs, evidence.performance])
		for(const { sha256 } of sources) assert.match(sha256, /^[a-f0-9]{64}$/);
});

test('do not silently compare a changed workload, different timing mode, or missing target', () => {
	for(const mutation of [
		calls => { calls.python.operation = 'add'; }
		, calls => { calls.jvm.timingMode = 'whole-invocation'; }
		, calls => { delete calls.ruby; }
		, calls => { calls.c.durationNanoseconds = 0; }
	]){
		const fixture = structuredClone(evidence);
		mutation(fixture.runs[0].calls);
		assert.throws(() => benchmarkGuide(fixture));
	}
});

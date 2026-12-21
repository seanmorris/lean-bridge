/** @file Keep Pages independent of the four repository-wide CI suites. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { checkDispatch, libraryFilters, workflowsFor } from './ci-scope.mjs';

const events = ['push', 'pull_request'];
const repo = 'seanmorris/lean-bridge';
const before = '1'.repeat(40);
const head = '2'.repeat(40);
const payload = {
	repository: { full_name: repo }, before, after: head
	, pull_request: { number: 17, base: { sha: before }, head: { sha: head } }
};

test('library workflows share exclusions; only the root README can skip the Pages dispatch backstop', async () => {
	const workflow = name => readFile('.github/workflows/' + name + '.yml', 'utf8');
	const pages = await workflow('demos-pages');
	assert.match(pages, /run: node site\/ci-scope\.mjs/u);
	const filters = libraryFilters.map(pattern => "      - '" + pattern + "'").join('\n');
	for(const event of events)
	{
		for(const name of ['demos-pages', ...workflowsFor(['src/build.mjs'], event)])
		{
			const body = (await workflow(name)).split('  ' + event + ':\n')[1].split(/^(?: {2})?\w/mu)[0];
			const expected = name === 'demos-pages' ? "      - '**'\n      - '!README.md'" : filters;
			assert.equal(body.split('    paths:\n')[1]?.trimEnd(), expected, name + ' ' + event);
		}
	}
});

test('README-only changes skip library CI without hiding other inputs', () => {
	for(const event of events)
	{
		assert.deepEqual(workflowsFor(['README.md'], event), []);
		assert.deepEqual(workflowsFor(['README.md', 'demos/README.md'], event), ['demo-benchmarks']);
		for(const file of ['src/README.md', 'docs/evidence/README.md', 'README.md.bak', 'src/build.mjs'])
			assert.deepEqual(workflowsFor(['README.md', file], event), workflowsFor(['package.json'], event), file);
	}
});

test('a gallery update needs demo benchmarks, but one library input restores the whole suite', () => {
	const update = [
		'site-smgen/controller.mjs', 'site/app/routes/life.tsx'
		, 'integrations/vite/specialize.mjs', 'docs/consume/python.md'
		, 'docs/javascript-typescript.md', 'scripts/build-demos-site.mjs'
	];
	for(const event of events)
	{
		assert.deepEqual(workflowsFor(update, event), []);
		const gallery = [...update, 'demos/lean-life/Life.lean', 'demos/shared/gallery-new.wasm'];
		assert.deepEqual(workflowsFor(gallery, event), ['demo-benchmarks']);
		for(const file of [
			'src/build.mjs', 'package-lock.json', 'docs/evidence/receipt.md'
			, 'docs/type-surface.v1.json', 'integrations/other/test.mjs'
			, '.github/workflows/quality.yml', 'scripts/bootstrap-toolchains.sh'
			, 'unknown'
		])
			assert.deepEqual(workflowsFor([...gallery, file], event), [
				'consumer-matrix', 'quality'
				, event === 'push' ? 'performance' : 'reproducible-release'
				, 'demo-benchmarks'
			], file);
	}
});

test('large diffs require real dispatch for the same revision and event, including changes beyond file 300', () => {
	for(const event of events)
	{
		const paths = Array.from({ length: 300 }, (_, i) => 'site/' + i);
		const runs = [];
		const run = (cmd, args) => {
			if(cmd === 'git')
			{
				const range = before + (event === 'push' ? '..' : '...') + head;
				assert.deepEqual(args, ['diff', '--no-renames', '--name-only', '-z', range, '--']);
				return paths.join('\0') + '\0';
			}
			assert.equal(cmd, 'gh');
			return JSON.stringify({ workflow_runs: runs });
		};
		const check = () => checkDispatch(event, payload, run);
		check();
		paths.push('src/renamed-away.mjs', 'demos/new.mjs');
		assert.throws(check, /missing required workflows/u);
		for(const name of workflowsFor(paths, event))
			runs.push({
				path: '.github/workflows/' + name + '.yml', head_sha: head, event
				, pull_requests: [{ number: 17 }], head_branch: 'master'
			});
		check();
		runs[0].head_sha = before;
		assert.throws(check, /consumer-matrix/u);
	}
	checkDispatch('workflow_dispatch', {}, () => assert.fail('manual dispatch must not filter'));
});

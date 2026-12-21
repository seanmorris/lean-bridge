/** @file Keep the Pages shortcut conservative and both browser audits blocking. */
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { checkPages, pagesExitCode } from '../scripts/check-pages.mjs';
import { checkedMerge, verifiedBaseline } from '../scripts/pages-demo-scope.mjs';

const repo = 'seanmorris/lean-bridge';
const sha = 'a'.repeat(40);
const env = { GITHUB_EVENT_NAME: 'push', GITHUB_REPOSITORY: repo, GITHUB_SHA: sha };
const baseline = {
	head_repository: { full_name: repo }
	, head_branch: 'master'
	, head_sha: 'b'.repeat(40)
	, event: 'workflow_dispatch'
	, path: '.github/workflows/demos-pages.yml'
	, conclusion: 'success'
};
const commands = (files, run = baseline) => (command, args) => {
	if(command === 'gh') return JSON.stringify({ workflow_runs: [run] });
	if(args[0] === 'rev-parse') return sha;
	if(args[0] === 'merge-base') return '';
	assert.deepEqual(args, ['diff', '--no-renames', '--name-only', '-z', baseline.head_sha, sha, '--']);
	return files.join('\0') + '\0';
};

test('only presentation changes after a successful master run can reuse tracked Wasm', () => {
	const css = 'site/app/styles.css';
	const files = [
		css, 'docs/lean/setup.md'
		, 'site-smgen/templates/gallery.php', 'demos/shared/site.css'
	];
	assert.equal(verifiedBaseline(env, commands(files)), baseline.head_sha);
	for(const file of [
		'demos/lean-dijkstra/Dijkstra.lean'
		, 'demos/lean-dinic/bridge.c'
		, 'demos/lean-tutte/build.sh'
		, 'demos/lean-myers/runtime/lean-myers.wasm'
		, 'demos/lean-myers/runtime/proof-audit.json'
		, 'scripts/bootstrap-toolchains.sh', 'lean-toolchain', 'package-lock.json'
		, 'docs/evidence/receipt.md'
		, 'site/docs-browser-check.mjs'
		, 'new-file'
		, 'site/app/x.css\nextra'
	])
		assert.equal(verifiedBaseline(env, commands([file, css])), null, file);
});

test('manual, missing, mismatched and inaccessible baselines require a full build', () => {
	const run = commands([]);
	assert.equal(verifiedBaseline({ ...env, GITHUB_EVENT_NAME: 'workflow_dispatch' }, run), null);
	assert.equal(verifiedBaseline({ ...env, GITHUB_SHA: 'other' }, run), null);
	for(const patch of [
		{ conclusion: 'cancelled' }, { head_repository: { full_name: 'fork/repo' } }
		, { path: 'other.yml' }
		, { head_sha: '--help' }
		, { head_branch: 'feature' }
		, { event: 'pull_request' }
	])
		assert.equal(verifiedBaseline(env, commands([], { ...baseline, ...patch })), null);
	assert.equal(verifiedBaseline(env, () => '{"workflow_runs":[]}'), null);
	for(const failed of ['api', 'merge-base', 'diff'])
	{
		assert.equal(verifiedBaseline(env, (cmd, args) => {
			if(args[0] === failed) throw new Error(failed);
			return run(cmd, args);
		}), null);
	}
});

test('only the exact checked merge can skip repeat presentation audits', () => {
	const tree = '1'.repeat(40), base = '2'.repeat(40), head = '3'.repeat(40);
	const merge = '4'.repeat(40);
	const context = { ...env, GITHUB_REF: 'refs/heads/master' };
	const pr = { ...baseline, event: 'pull_request', head_sha: head, display_title: 'Pages ' + merge };
	const commit = { sha: merge, tree: { sha: tree }, parents: [{ sha: base }, { sha: head }] };
	const run = (row = pr, result = commit) => (cmd, args) => {
		if(cmd === 'git') return [tree, base, head].join(' ');
		return JSON.stringify(args[1].includes('git/commits') ? result : { workflow_runs: [row] });
	};
	assert.equal(checkedMerge(context, run()), true);
	assert.equal(checkedMerge(env, run()), false);
	for(const patch of [
		{ conclusion: 'failure' }
		, { head_repository: { full_name: 'other' } }
		, { head_sha: sha }
		, { display_title: 'Pages ../other' }
		, { path: 'other' }
		, { event: 'push' }
	])
		assert.equal(checkedMerge(context, run({ ...pr, ...patch })), false);
	for(const patch of [{ tree: { sha } }, { parents: [{ sha: head }, { sha: base }] }, { sha }])
		assert.equal(checkedMerge(context, run(pr, { ...commit, ...patch })), false);
});

test('a verified merge still assembles and checks its own artifact', async t => {
	t.mock.method(console, 'log', () => {});
	t.mock.method(console, 'error', () => {});
	const results = await checkPages({
		mode: 'verified-merge'
		, run: async command => {
			if(command.includes('site:check')) throw Error('invalid master build');
		}
	});
	assert.deepEqual(results.map(r => r.name), [
		'Site assembly', 'Site inventory'
		, 'SMGen, search and discovery', 'Generated files'
	]);
	assert.equal(pagesExitCode(results), 1);
	await assert.rejects(checkPages({ mode: 'no-checks' }), /Unknown Pages mode/u);
});

test('presentation audits use a bounded queue and drain it after a failure', async t => {
	t.mock.method(console, 'log', () => {});
	t.mock.method(console, 'error', () => {});
	let peak = 0, active = 0;
	const engines = [];
	const run = async (args, options) => {
		if(!args.includes('site/browser-check.mjs')) return;
		engines.push(options.SITE_BROWSERS);
		peak = Math.max(peak, ++active);
		await setImmediate();
		active--;
		if(options.SITE_BROWSERS === 'firefox') throw Error('broken link');
	};
	const results = await checkPages({ mode: 'presentation', workers: 3, run });
	assert.equal(peak, 3);
	assert.deepEqual(engines.sort(), ['chromium', 'firefox', 'webkit']);
	assert.equal(pagesExitCode(results), 1);
});

test('Pages waits for both browser suites and fails if either fails', async t => {
	t.mock.method(console, 'log', () => {});
	t.mock.method(console, 'error', () => {});
	const gallery = 'demos/browser-check.mjs';
	const navigation = 'site/browser-check.mjs';
	const engines = ['chromium', 'firefox', 'webkit'];
	for(const failures of [[], [gallery], [navigation], [gallery, navigation]])
	{
		const completed = [];
		const run = async ([, script], options) => {
			if(script !== gallery && script !== navigation) return;
			const engine = script === gallery ? options.DEMO_BROWSERS : options.SITE_BROWSERS;
			// Let the other audit fail first so a premature return loses a result.
			if(engine === 'firefox' && failures.includes(script))
			{
				completed.push([engine, script]);
				throw new Error('deliberate browser failure');
			}
			await setImmediate();
			completed.push([engine, script]);
		};
		const results = await checkPages({ run });
		assert.deepEqual(completed.sort(), engines.flatMap(engine => [[engine, gallery], [engine, navigation]]).sort());
		assert.deepEqual(results.filter(row => row.status !== 'passed').map(row => row.name),
			failures.map(script => script === gallery ? 'Gallery: firefox' : 'Navigation: firefox'));
		assert.equal(pagesExitCode(results), failures.length ? 1 : 0);
	}
});

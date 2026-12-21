/** @file Backstop GitHub's 300-file path-filter limit in the unfiltered Pages run. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoots = ['site/', 'site-smgen/', 'demos/', 'integrations/vite/'];
const siteScripts = ['scripts/build-demos-site.mjs'];
export const libraryFilters = [
	'**'
	, ...siteRoots.map(root => '!' + root + '**')
	, ...siteScripts.map(file => '!' + file)
	, '!README.md', '!docs/**/*.md', 'docs/evidence/**'
];

const siteFile = path => path === 'README.md' || siteRoots.some(root => path.startsWith(root)) || siteScripts.includes(path)
	|| (path.startsWith('docs/') && !path.startsWith('docs/evidence/') && path.endsWith('.md'));

/**
 * The PR diff starts at the merge base. Push filters compare the two tips.
 * Never let a rename into the gallery hide a deletion from the library.
 *
 * @param paths - Complete changed paths, without rename detection.
 * @param event - GitHub event name.
 */
export function workflowsFor(paths, event)
{
	const workflows = [];
	if(paths.some(path => !siteFile(path)))
		workflows.push('consumer-matrix', 'quality', event === 'push' ? 'performance' : 'reproducible-release');
	if(paths.some(path => path.startsWith('demos/') || path === '.github/workflows/demo-benchmarks.yml'))
		workflows.push('demo-benchmarks');
	return workflows;
}

const execute = (command, args) => execFileSync(command, args, {
	encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024
});

/**
 * Check dispatch, not completion. The other workflows report their own results.
 *
 * @param event - GitHub event name.
 * @param payload - Event data from the runner.
 * @param run - Command runner for Git and the read-only Actions API.
 */
export function checkDispatch(event, payload, run = execute)
{
	if(!['push', 'pull_request'].includes(event)) return;
	const pr = event === 'pull_request' ? payload.pull_request : null;
	const before = pr ? pr.base.sha : payload.before;
	const head = pr ? pr.head.sha : payload.after;
	if(![before, head].every(sha => /^[0-9a-f]{40}$/u.test(sha))) throw Error('Invalid change range');
	const range = pr ? before + '...' + head : before + '..' + head;
	const paths = run('git', ['diff', '--no-renames', '--name-only', '-z', range, '--']).split('\0').filter(Boolean);
	const required = workflowsFor(paths, event);
	console.log(paths.length + ' changed paths; expected companion workflows:', required.join(', ') || 'none');
	if(paths.length <= 300 || !required.length) return;

	const endpoint = 'repos/' + payload.repository.full_name + '/actions/runs?event=' + event + '&head_sha=' + head + '&per_page=100';
	const { workflow_runs: runs } = JSON.parse(run('gh', ['api', endpoint]));
	const missing = required.filter(name => !runs.some(item =>
		item.path === '.github/workflows/' + name + '.yml' && item.head_sha === head && item.event === event
		&& (pr ? item.pull_requests.some(link => link.number === pr.number) : item.head_branch === 'master')));
	if(missing.length)
		throw Error('Large diff missing required workflows: ' + missing.join(', ') + '. Split the change before publishing.');
}

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
	checkDispatch(process.env.GITHUB_EVENT_NAME, JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')));

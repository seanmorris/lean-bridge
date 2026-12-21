/** @file Reuse only committed Wasm identical to a successful ancestor on master. */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// An allowlist, not a list of known compiler inputs. Unrecognized paths trigger a full build.
const presentation = [
	/^docs\/(?!evidence\/).+\.md$/u
	, /^(?:site\/app|demos|site-smgen)\/.+\.css$/u
	, /^site-smgen\/templates\/[^/]+\.php$/u
];
const execute = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 30000 });

/**
 * Select the fast path only with positive evidence from the Pages workflow.
 *
 * @param env - GitHub Actions context.
 * @param run - Command runner, replaceable for offline failure tests.
 */
export function verifiedBaseline(env, run = execute)
{
	const { GITHUB_REPOSITORY: repo, GITHUB_EVENT_NAME: event, GITHUB_SHA: sha } = env;
	if(!['push', 'pull_request'].includes(event) || !repo || !sha) return null;
	try
	{
		const endpoint = 'repos/' + repo + '/actions/workflows/demos-pages.yml/runs';
		const response = run('gh', ['api', endpoint + '?branch=master&status=success&per_page=1']);
		const base = JSON.parse(response).workflow_runs[0];
		if(base?.head_repository?.full_name !== repo || base.head_branch !== 'master'
			|| base.path !== '.github/workflows/demos-pages.yml' || base.conclusion !== 'success'
			|| !['push', 'workflow_dispatch'].includes(base.event)
			|| !/^[0-9a-f]{40}$/u.test(base.head_sha)) return null;
		if(run('git', ['rev-parse', 'HEAD']).trim() !== sha) return null;
		run('git', ['merge-base', '--is-ancestor', base.head_sha, sha]);
		// Compare both ends of renames, including deletions, outside the sparse checkout.
		const changed = run('git', ['diff', '--no-renames', '--name-only', '-z', base.head_sha, sha, '--']);
		if(changed.split('\0').some(path => path && !presentation.some(pattern => pattern.test(path)))) return null;
		return base.head_sha;
	}
	catch
	{
		console.warn('Cannot establish a verified Pages baseline; rebuilding all demos.');
		return null;
	}
}

/**
 * Reuse checks, never files, from this exact two-parent merge. The workflow
 * title records the synthetic checkout SHA; Actions head_sha is the topic tip.
 *
 * @param env - GitHub Actions context.
 * @param run - Read-only command runner.
 */
export function checkedMerge(env, run = execute)
{
	const { GITHUB_REPOSITORY: repo, GITHUB_EVENT_NAME: event, GITHUB_SHA: sha, GITHUB_REF: ref } = env;
	if(event !== 'push' || ref !== 'refs/heads/master') return false;
	try
	{
		const [tree, base, head, extra] = run('git', ['show', '-s', '--format=%T %P', sha]).trim().split(' ');
		if(extra || ![tree, base, head].every(id => /^[a-f0-9]{40}$/u.test(id))) return false;
		const api = path => JSON.parse(run('gh', ['api', 'repos/' + repo + '/' + path]));
		const runs = api('actions/workflows/demos-pages.yml/runs?event=pull_request&head_sha=' + head + '&status=success&per_page=10');
		for(const pr of runs.workflow_runs)
		{
			const match = /^Pages ([a-f0-9]{40})$/u.exec(pr.display_title);
			if(!match || pr.event !== 'pull_request' || pr.head_repository?.full_name !== repo
				|| pr.path !== '.github/workflows/demos-pages.yml' || pr.conclusion !== 'success'
				|| pr.head_sha !== head) continue;
			const tested = api('git/commits/' + match[1]);
			if(tested.sha === match[1] && tested.tree.sha === tree && tested.parents.length === 2
				&& tested.parents[0].sha === base && tested.parents[1].sha === head) return true;
		}
	}
	catch
	{
		console.warn('Cannot confirm the PR tree; running presentation checks again.');
	}
	return false;
}

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
{
	const baseline = verifiedBaseline(process.env);
	const mode = !baseline ? 'full' : checkedMerge(process.env) ? 'verified-merge' : 'presentation';
	console.log('Pages checks:', mode, baseline ?? '');
	appendFileSync(process.env.GITHUB_OUTPUT, 'mode=' + mode + '\n');
}

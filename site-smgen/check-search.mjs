/** @file Verify the actual binary index, reader and on-demand browser path. */
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { docPages } from '../site/registry.mjs';

/**
 * Check every guide name and alias against the bundled reader.
 *
 * @param root - Checked deployment directory.
 */
export async function checkCorpus(root)
{
	const { openSearch } = await import(pathToFileURL(root + '/assets/search.mjs'));
	const bytes = await readFile(root + '/search.bin');
	const rank = openSearch(bytes);
	let count = 0;
	for(const guide of docPages.filter(page => !page.legacy))
	{
		for(const name of [guide.title, ...guide.searchAliases ?? []])
		{
			const hits = rank(name);
			assert.equal(hits[0]?.route, guide.route, name);
			assert(hits.length <= 6);
			count++;
		}
	}
	assert.equal(rank('unreachable')[0]?.route, '/docs/concepts/dijkstra/');
	for(const prefix of ['reproducib', 'unreach']) assert(rank(prefix).length, prefix);
	assert.deepEqual(rank('zzyzxnomatchingterm'), []);
	assert.throws(() => openSearch(bytes.subarray(0, -1)));
	const unknown = Buffer.from(bytes);
	unknown.write('fake', unknown.indexOf('docs/'));
	assert.throws(() => openSearch(unknown), /Mismatched guide/);
	console.log('Search:', count, 'titles and aliases;', gzipSync(bytes).length, 'gzip bytes');
}

/**
 * A bad index must not disable search permanently or display stale matches.
 *
 * @param browser - Playwright instance.
 * @param home - Deployment root.
 */
export async function checkRetry(browser, home)
{
	const page = await browser.newPage();
	try
	{
		let requests = 0;
		await page.route(home + 'search.bin', route => {
			requests++;
			if(requests === 1) return route.fulfill({ body: 'not an index' });
			return route.continue();
		});
		await page.goto(home + 'docs/');
		// Dispatch input without focus so the first attempt exercises the retry UI.
		await page.locator('#doc-search').evaluate(input => {
			input.value = 'JS';
			input.dispatchEvent(new globalThis.Event('input'));
		});
		await page.getByRole('button', { name: 'Retry search' }).click({ timeout: 5000 });
		await page.locator('.search-results a').first().waitFor({ timeout: 5000 });
		assert.equal(requests, 2);
	} finally
	{
		await page.close();
	}
}

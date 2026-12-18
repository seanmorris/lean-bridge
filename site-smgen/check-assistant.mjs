/** @file Verify local assistant citations and lazy loading without downloading a model. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { docPages, prerenderPaths } from '../site/registry.mjs';

/**
 * Test the exact published corpus and simulate a compatible adapter for the UI.
 *
 * @param browser - Playwright browser.
 * @param base - Local preview URL, including the project prefix.
 * @param root - Staged output directory.
 * @param identity - Site inventory with the deployed base path.
 */
export async function checkAssistant(browser, base, root, identity)
{
	const { siteBase } = identity;
	const current = new Set(docPages.filter(p => !p.legacy).map(p => p.route));
	const pages = new Map();
	for(const path of prerenderPaths)
	{
		const html = await readFile(root + path + 'index.html', 'utf8');
		assert.equal(html.includes('src="' + siteBase + '__smgen-assistant/loader.js"'), current.has(path), path);
		if(current.has(path)) pages.set(siteBase + path.slice(1) + 'index.html', html);
	}
	const corpus = JSON.parse(await readFile(root + '/__smgen-assistant/corpus.json', 'utf8'));
	assert.deepEqual(new Set(corpus.sources.map(s => s.url)), new Set(pages.keys()));
	assert.deepEqual(new Set(corpus.chunks.map(c => c.sourceId)), new Set(corpus.sources.map(s => s.id)));
	for(const { url } of corpus.chunks)
	{
		const [path, fragment] = url.split('#');
		assert(pages.has(path), url);
		if(fragment) assert(pages.get(path).includes('id="' + decodeURIComponent(fragment) + '"'), url);
	}

	const unsupported = await browser.newPage();
	await unsupported.addInitScript(() => Object.defineProperty(globalThis.navigator, 'gpu', { value: undefined }));
	await unsupported.goto(base + 'docs/');
	assert.equal(await unsupported.locator('[data-smgen-assistant-launcher]:visible').count(), 0);
	await unsupported.close();

	const page = await browser.newPage();
	const requests = [];
	await page.route('**/*', route => {
		const url = route.request().url();
		requests.push(url);
		return url.startsWith(base) ? route.continue() : route.abort();
	});
	const launcher = page.getByRole('button', { name: 'Open documentation assistant' });
	await page.addInitScript(() => {
		const adapter = {
			features: new Set()
			, limits: {
				maxBufferSize: 2 ** 30, maxStorageBufferBindingSize: 2 ** 30
				, maxComputeWorkgroupStorageSize: 65536, maxStorageBuffersPerShaderStage: 16
			}
		};
		Object.defineProperty(globalThis.navigator, 'gpu', { value: { requestAdapter: async () => adapter } });
	});
	await page.goto(base + 'docs/');
	await launcher.waitFor({ timeout: 8000 });
	assert.equal(await page.locator('iframe').count(), 0);
	for(const url of requests.filter(u => u.includes('/__smgen-assistant/')))
		assert.match(url, /\/(?:loader\.js|config\.json)$/);
	await launcher.click();
	const frame = page.frameLocator('iframe[title="Documentation assistant"]');
	await frame.locator('#question:enabled').waitFor({ timeout: 8000 });
	assert.equal(await frame.locator('h1').innerText(), 'Ask Lean Bridge');
	assert(requests.some(url => url.includes('/__smgen-assistant/corpus.json')));
	assert(requests.every(url => url.startsWith(base) && !url.includes('engine-worker')), 'Unexpected model request');
	await frame.locator('#close').click();
	await launcher.waitFor();
	await page.close();
	console.log('Assistant:', pages.size, 'guides,', corpus.chunks.length, 'passages; model not started');
}

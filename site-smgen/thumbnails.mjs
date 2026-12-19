/**
 * Capture the gallery thumbnails from the preview build, so each card shows
 * the demo it opens. Run `node site-smgen/build.mjs` first, then
 * `node site-smgen/thumbnails.mjs [slug …]`, review the images and rebuild.
 *
 * @file
 */
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { demos } from '../site/registry.mjs';
import { waitForWorkbench } from '../site/workbench-readiness.mjs';
import { openBrowser } from './browser.mjs';
import { startPreview } from './serve.mjs';

const project = import.meta.dirname;
const output = join(project, 'thumbnails');
const { siteBase } = JSON.parse(await readFile(join(project, 'dist/build-identity.json'), 'utf8'));
const only = new Set(process.argv.slice(2));
// The workbench is 62 px narrower than the page, so it is 1280 px wide here and 640 px at half density.
const viewport = { width: 1342, height: 900 };
const settle = 1500;

/**
 * Step the cache timeline far enough to show hits, misses and an eviction.
 *
 * @param page - Page showing the LRU demo.
 */
async function fillCache(page)
{
	for(let i = 0; i < 7; i++) await page.locator('#step:enabled').click();
}

// Demos that open empty are posed before the capture.
const poses = { 'lean-lru-cache': fillCache };
const server = await startPreview(siteBase);
const browser = await openBrowser();

try
{
	await mkdir(output, { recursive: true });
	const context = await browser.newContext({ viewport, deviceScaleFactor: .5, colorScheme: 'dark' });
	for(const { slug, canonicalPage } of demos)
	{
		if(only.size && !only.has(slug)) continue;
		const page = await context.newPage();
		await page.goto(new URL(canonicalPage.slice(1), server.url).href);
		const lab = page.locator('[data-thumbnail], .theme-lab, .tutte-lab, .lab').first();
		await waitForWorkbench(page, slug);
		await poses[slug]?.(page);
		// Posing can scroll the page; the clip below is measured from the top.
		await page.evaluate(() => globalThis.scrollTo(0, 0));
		// Entry transitions and first paints finish shortly after the result arrives.
		await page.waitForTimeout(settle);
		const box = await lab.boundingBox();
		// A short workbench is centered in the frame; the card background fills the rest.
		const height = box.width * 9 / 16;
		const clip = { x: box.x, y: Math.max(0, box.y - Math.max(0, height - box.height) / 2), width: box.width, height };
		await page.screenshot({ path: join(output, slug + '.jpg'), type: 'jpeg', quality: 74, fullPage: true, clip });
		await page.close();
		console.log('Captured', slug);
	}
} finally
{
	await browser.close();
	await server.close();
}

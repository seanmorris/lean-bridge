/**
 * Capture the two pictures the home hero shows where WebGL is missing: the
 * bridge as hero-model.mjs draws it at rest, on the dark page and on the light
 * one. Run `node site-smgen/build.mjs` first, then
 * `node site-smgen/hero-pictures.mjs`, review `hero/` and rebuild.
 *
 * @file
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { themeStorageKey } from '../site/theme.mjs';
import { openBrowser } from './browser.mjs';
import { startPreview } from './serve.mjs';

const project = import.meta.dirname;
const { siteBase } = JSON.parse(await readFile(join(project, 'dist/build-identity.json'), 'utf8'));
const server = await startPreview(siteBase);
// A headless browser draws WebGL in software only when asked to.
const browser = await openBrowser(['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']);

try
{
	for(const theme of ['dark', 'light'])
	{
		// At this width the figure is 560 px wide; twice the density gives a picture for sharp screens.
		const context = await browser.newContext({ viewport: { width: 1343, height: 800 }, deviceScaleFactor: 2 });
		await context.addInitScript(([key, value]) => globalThis.localStorage.setItem(key, value), [themeStorageKey, theme]);
		const page = await context.newPage();
		await page.goto(server.url);
		const figure = page.locator('.hero-model[data-state="model"]');
		await figure.waitFor();
		// The canvas fades in.
		await page.waitForTimeout(800);
		// Without the page's own background the capture keeps the model's transparency.
		await page.addStyleTag({ content: ':root, body { background: transparent !important; }' });
		const png = await figure.screenshot({ omitBackground: true });
		// The browser re-encodes the capture as WebP, a quarter of the PNG's size with the same transparency.
		const webp = await page.evaluate(async source => {
			const image = new globalThis.Image();
			image.src = 'data:image/png;base64,' + source;
			await image.decode();
			const canvas = globalThis.document.createElement('canvas');
			Object.assign(canvas, { width: image.naturalWidth, height: image.naturalHeight });
			canvas.getContext('2d').drawImage(image, 0, 0);
			return { data: canvas.toDataURL('image/webp', .92).split(',')[1], width: canvas.width, height: canvas.height };
		}, png.toString('base64'));
		await writeFile(join(project, 'hero', `lean-bridge-${theme}.webp`), Buffer.from(webp.data, 'base64'));
		await context.close();
		console.log('Captured', theme, webp.width + ' × ' + webp.height);
	}
} finally
{
	await browser.close();
	await server.close();
}

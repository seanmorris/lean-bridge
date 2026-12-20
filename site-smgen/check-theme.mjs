/** @file Exercise the theme switch: the system default, a stored choice, and a demo stage that keeps its colors. */
import assert from 'node:assert/strict';
import { themeColors, themeStorageKey } from '../site/theme.mjs';
import { waitForWorkbench } from '../site/workbench-readiness.mjs';

const color = (page, selector, property = 'color') => page.locator(selector).first()
	.evaluate((element, name) => globalThis.getComputedStyle(element).getPropertyValue(name), property);

/**
 * Check that a page follows the system setting until the visitor chooses, that the choice reaches the next
 * page, and that only the frame of a demo page changes color.
 *
 * @param browser - Playwright browser.
 * @param home - Preview root including deployment prefix.
 */
export async function checkTheme(browser, home)
{
	for(const system of ['dark', 'light'])
	{
		const other = system === 'dark' ? 'light' : 'dark';
		const width = system === 'dark' ? 320 : 1280;
		const context = await browser.newContext({ colorScheme: system, viewport: { width, height: 800 } });
		try
		{
			const page = await context.newPage();
			await page.goto(home);
			const root = page.locator('html');
			const toggle = page.locator('.theme-toggle');
			const search = await page.locator('#doc-search').boundingBox();
			assert(search && search.width >= 38, 'Search remains tappable beside the theme switch');
			assert.match(await root.getAttribute('class'), new RegExp(`\\b${system}\\b`, 'u'), 'A page follows the system setting');
			assert.equal(await toggle.getAttribute('aria-label'), `Switch to ${other} theme`);
			const before = await color(page, 'html', 'background-color');
			await toggle.click();
			assert.match(await root.getAttribute('class'), new RegExp(`\\b${other}\\b`, 'u'), 'The switch selects the other theme');
			assert.notEqual(await color(page, 'html', 'background-color'), before);
			assert.equal(await toggle.getAttribute('aria-label'), `Switch to ${system} theme`);
			assert.equal(await page.evaluate(key => globalThis.localStorage.getItem(key), themeStorageKey), other);
			assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), themeColors[other]);
			// The stored choice wins over the system setting on the next page.
			await page.goto(home + 'docs/');
			assert.match(await root.getAttribute('class'), new RegExp(`\\b${other}\\b`, 'u'), 'The choice reaches the next page');
		} finally
		{
			await context.close();
		}
	}

	// A demo stage is a dark panel in both themes: switching changes its frame and not the stage.
	// Reduced motion stops the stage's own transitions, so two readings of an idle stage are equal.
	const context = await browser.newContext({ colorScheme: 'dark', reducedMotion: 'reduce' });
	try
	{
		const page = await context.newPage();
		await page.goto(home + 'demos/lean-dijkstra/');
		await waitForWorkbench(page, 'lean-dijkstra');
		const stage = () => page.locator('.theme-lab').first().evaluate(lab => [lab, ...lab.querySelectorAll('*')].map(element => {
			const style = globalThis.getComputedStyle(element);
			return [style.color, style.backgroundColor, style.backgroundImage, style.borderTopColor].join(' ');
		}).join('\n'));
		let dark = await stage();
		for(let previous = null; previous !== dark; dark = await stage())
		{
			previous = dark;
			await page.waitForTimeout(200);
		}
		const title = await color(page, '.demo-intro h1');
		await page.locator('.theme-toggle').click();
		assert.match(await page.locator('html').getAttribute('class'), /\blight\b/u);
		assert.equal(await stage(), dark, 'The stage keeps its colors in the light theme');
		assert.notEqual(await color(page, '.demo-intro h1'), title, 'The frame follows the theme');
	} finally
	{
		await context.close();
	}

	// Without script the page is dark and offers no switch.
	const plain = await browser.newPage({ javaScriptEnabled: false, colorScheme: 'light' });
	try
	{
		await plain.goto(home);
		assert.equal(await plain.locator('html').getAttribute('class'), 'dark');
		assert.equal(await plain.locator('.theme-toggle').isVisible(), false);
	} finally
	{
		await plain.close();
	}
}

/** @file Exercise SMGen navigation without relying on the browser's cache policy. */
import assert from 'node:assert/strict';

/**
 * Check prefetch intent, primary activation and native interaction paths.
 *
 * @param browser - Playwright browser.
 * @param home - Preview root including deployment prefix.
 */
export async function checkLinks(browser, home)
{
	const page = await browser.newPage();
	try
	{
		await page.goto(home);
		const hints = page.locator('link[rel="prefetch"][as="document"]');
		const target = home + 'docs/';
		const link = page.locator('.site-links a').filter({ hasText: /^Docs$/ });
		// A quick pass over a link must not queue a fetch. Exercise a nested target.
		const card = page.locator('.demo-card h3').first();
		await card.evaluate(el => {
			for(const type of ['mouseover', 'mouseout'])
				el.dispatchEvent(new globalThis.MouseEvent(type, { bubbles: true }));
		});
		await link.hover();
		await hints.first().waitFor({ state: 'attached', timeout: 3000 });
		assert.deepEqual(await hints.evaluateAll(els => els.map(el => el.href)), [target]);
		assert.equal(page.url(), home);

		await page.mouse.down();
		await page.waitForURL(target, { timeout: 3000 });
		assert.equal(await page.locator('main h1:focus').count(), 0, 'Mouse navigation must not focus the heading');
		await page.mouse.up();
		await page.goBack();
		assert.equal(page.url(), home);
		const native = await link.evaluate(el => {
			const cases = [
				{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }
				, { altKey: true }, { button: 1 }, { button: 2 }
			];
			const down = (anchor, options) => anchor.dispatchEvent(new globalThis.MouseEvent('mousedown', {
				bubbles: true, cancelable: true, ...options
			}));
			return cases.every(options => down(el, options))
				&& down(globalThis.document.querySelector('.skip-link'))
				&& down(globalThis.document.querySelector('.site-links a[href^="https:"]'))
				&& down(globalThis.document.querySelector('.footer-links a[href$=".xml"]'));
		});
		assert(native, 'Modified clicks, anchors, offsite links and feeds should remain native');

		const [file] = await Promise.all([
			page.waitForEvent('popup', { timeout: 5000 })
			, page.locator('.footer-links a[href$="/llms.txt"]').click()
		]);
		await file.waitForURL(home + 'llms.txt');
		await file.close();
		assert.equal(page.url(), home, 'Opening a file keeps the original page in place');

		// Block the synthetic activation so mouseup happens on the same document.
		await card.evaluate(el => {
			const anchor = el.closest('a');
			anchor.dataset.count = '0';
			anchor.addEventListener('click', event => {
				event.preventDefault();
				anchor.dataset.count = String(Number(anchor.dataset.count) + 1);
			});
		});
		await card.click();
		assert.equal(await card.evaluate(el => el.closest('a').dataset.count), '1');
		await link.press('Enter');
		await page.waitForURL(target, { timeout: 3000 });
		assert.equal(await page.locator('main h1:focus').count(), 0, 'Keyboard navigation must not focus the heading');

		// Record animation events, not a screenshot of a 200 ms effect.
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.addInitScript(() => {
			globalThis.headingCues = [];
			globalThis.document.addEventListener('animationstart', event => {
				if(event.animationName === 'heading-flicker') globalThis.headingCues.push(event.target.id);
			});
		});
		const guide = target + 'lean/export-decisions/';
		const start = 'choose-a-checked-constructor';
		await page.goto(guide + '#' + start);
		const expectCue = async id => {
			await page.waitForURL(guide + '#' + id);
			await page.waitForFunction(() => globalThis.headingCues.length > 0, null, { timeout: 3000 });
			await page.locator('.flickering').waitFor({ state: 'detached' });
			assert.deepEqual(await page.evaluate(() => globalThis.headingCues.splice(0)), [id]);
		};
		await expectCue(start);
		const section = page.locator('.doc-outline a').last();
		const id = (await section.getAttribute('href')).slice(1);
		await section.click();
		await expectCue(id);
		await section.press('Enter');
		await expectCue(id);
		await page.locator('article a[href="#' + start + '"]').first().click();
		await expectCue(start);
		await page.goBack();
		await expectCue(id);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await section.click();
		await page.locator('.flickering').waitFor({ state: 'detached' });
		assert.deepEqual(await page.evaluate(() => globalThis.headingCues), []);
	} finally
	{
		await page.close();
	}
}

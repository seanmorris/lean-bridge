/** @file Exercise phone documentation answers without allowing GPU or model startup. */
import assert from 'node:assert/strict';

/**
 * Check the phone panel, citations, and keyboard viewport on a rebuilt site.
 *
 * @param browser - Playwright browser.
 * @param base - Preview URL, including the project prefix.
 */
export async function checkMobileAssistant(browser, base)
{
	const context = await browser.newContext({
		viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true
		, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
	});
	const errors = [];
	const modelRequests = [];
	try
	{
		await context.addInitScript(() => {
			Object.defineProperty(globalThis.navigator, 'gpu', {
				configurable: true
				, get: () => { throw Error('Phone documentation answers must not access WebGPU'); }
			});
			if(globalThis.top === globalThis)
			{
				const viewport = new EventTarget();
				Object.assign(viewport, { width: 430, height: 932, offsetLeft: 0, offsetTop: 0 });
				Object.defineProperty(globalThis, 'visualViewport', { configurable: true, value: viewport });
			}
		});
		await context.route('**/*', route => {
			const url = route.request().url();
			if(/huggingface|engine-worker|engine-client|retrieval-worker|\.wasm(?:\?|$)/u.test(url))
			{
				modelRequests.push(url);
				return route.abort();
			}
			return url.startsWith(base) ? route.fallback() : route.abort();
		});
		const page = await context.newPage();
		page.on('pageerror', error => errors.push(error.message));
		page.on('crash', () => errors.push('Page crashed'));
		await page.goto(base + 'docs/');
		const launcher = page.getByRole('button', { name: 'Open documentation assistant' });
		await launcher.click({ timeout: 8000 });
		const frame = page.frameLocator('iframe[title="Documentation assistant"]');
		await frame.locator('#question:enabled').waitFor({ timeout: 8000 });
		assert.equal(await frame.locator('#model-choice').isVisible(), false);
		assert.doesNotMatch(await frame.locator('#messages').innerText(), /880 MB|first question downloads/iu);
		await frame.locator('#question').fill('How do I install a JavaScript package?');
		await frame.locator('#submit').click();
		await frame.locator('.message.assistant .sources').last().waitFor({ timeout: 8000 });
		await frame.locator('#question:enabled').waitFor();
		const answer = await frame.locator('.message.assistant').last().innerText();
		assert(answer.length > 20);
		for(const layout of [
			{ width: 320, height: 700, top: 0 }
			, { width: 430, height: 400, top: 100 }
			, { width: 430, height: 260, top: 0, fontSize: 20 }
			, { width: 430, height: 932, top: 0 }
		]){
			await page.setViewportSize({ width: layout.width, height: 932 });
			await page.evaluate(layout => {
				globalThis.document.documentElement.style.fontSize = layout.fontSize ? layout.fontSize + 'px' : '';
				Object.assign(globalThis.visualViewport, { width: layout.width, height: layout.height, offsetTop: layout.top });
				globalThis.visualViewport.dispatchEvent(new Event('resize'));
			}, layout);
			const box = await page.locator('.smgen-assistant-shell').boundingBox();
			assert(box && box.x >= 0 && box.x + box.width <= layout.width + 1, JSON.stringify(box));
			assert(box.y >= layout.top && box.y + box.height <= layout.top + layout.height + 1, JSON.stringify(box));
			const fit = await frame.locator('body').evaluate(() => ({
				width: globalThis.document.documentElement.scrollWidth
				, viewport: globalThis.innerWidth
				, composerBottom: globalThis.document.querySelector('.composer').getBoundingClientRect().bottom
				, height: globalThis.innerHeight
				, inputSize: globalThis.getComputedStyle(globalThis.document.querySelector('#question')).fontSize
			}));
			assert(fit.width <= fit.viewport + 1 && fit.composerBottom <= fit.height + 1, JSON.stringify(fit));
			assert.equal(fit.inputSize, '16px');
		}
		await frame.locator('#close').click();
		await launcher.click();
		assert.equal(await frame.locator('.message.assistant').last().innerText(), answer);
		assert.deepEqual(modelRequests, [], 'Phone mode requested model assets');
		assert.deepEqual(errors, []);
		console.log('Assistant phone: cited answer, four viewports, reopen; no GPU or model requests');
	}
	finally
	{
		await context.close();
	}
}

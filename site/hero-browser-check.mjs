/** @file Exercise navigation while the homepage model is still loading. */
import assert from "node:assert/strict";

/**
 * Hold the model request open until the application explicitly cancels it.
 * Browser teardown alone must not count as cancelling the request.
 *
 * @param {import('playwright').Browser} browser Engine under test.
 * @param {string} baseURL Static deployment URL including the hosting prefix.
 */
export async function checkHeroNavigation(browser, baseURL)
{
	const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "no-preference" });
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	try
	{
		await page.goto(baseURL);
		await page.evaluate(() => {
			const fetch = globalThis.fetch;
			const model = globalThis.document.querySelector(".hero-model").dataset.heroModel;
			globalThis.fetch = (input, options) => {
				if(input !== model) return fetch(input, options);
				globalThis.sessionStorage.setItem("hero-download", "pending");
				return new Promise((resolve, reject) => {
					options?.signal?.addEventListener("abort", () => {
						globalThis.sessionStorage.setItem("hero-download", "aborted");
						reject(options.signal.reason);
					}, { once: true });
				});
			};
		});
		await page.locator(".hero-model").hover();
		// Engines without WebGL keep the static poster and never request the file.
		await page.waitForFunction(() => globalThis.sessionStorage.getItem("hero-download") === "pending"
			|| globalThis.document.querySelector(".hero-model").dataset.state === "picture");
		const pending = await page.evaluate(() => globalThis.sessionStorage.getItem("hero-download"));
		await page.locator('.site-links a[href$="/docs/"]').click();
		await page.waitForURL(new URL("docs/", baseURL).href);
		if(pending) assert.equal(await page.evaluate(() => globalThis.sessionStorage.getItem("hero-download")), "aborted");
		assert.deepEqual(errors, []);
	}
	finally
	{ await page.close(); }
}

/**
 * Exercise benchmark scheduling against the real percolation animation and Wasm exports.
 *
 * @file
 */

import { observeExit, exitSnapshot } from "./static-audit.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright";

/**
 * Check that scrolling and editing cannot make the benchmark compete with the demo.
 *
 * @param browser Browser engine under test.
 * @param baseURL Exact static deployment base.
 */
export const checkUnionFindBenchmarkScheduling = async (browser, baseURL) => {
	const base = new URL(baseURL);
	const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	const progress = () => page.locator("[data-benchmark-progress]").textContent();
	try
	{
		await page.goto(new URL("docs/", base).href);
		// Instrument only the benchmark's public solver, not partition() calls by the animation.
		const runtime = new URL("lean-union-find/runtime.mjs", base).href;
		await page.route(url => url.href === runtime, route => route.fulfill({
			contentType: "text/javascript"
			, body: `
				export * from "./runtime.mjs?original";
				import { preparePartition as prepare } from "./runtime.mjs?original";
				const audit = globalThis.unionBenchmarkAudit = { prepared: 0, released: 0, calls: 0, concurrent: 0, firstPreparation: null };
				const running = () => !globalThis.document.querySelector("#pause").disabled;
				export async function preparePartition(request) {
					audit.prepared++;
					audit.firstPreparation ??= { running: running(), filling: document.querySelectorAll(".site.filling").length };
					const run = await prepare(request);
					const solve = () => {
						audit.calls++;
						if (running()) audit.concurrent++;
						return run();
					};
					solve.dispose = () => { run.dispose(); audit.released++; };
					return solve;
				}
			`
		}));
		await page.locator('.site-links a[href$="/demos/"]').click();
		await page.locator('.demo-card a[href$="/demos/lean-union-find/"]').click();
		await page.waitForFunction(() => /^\d/u.test(globalThis.document.querySelector("#runtime")?.textContent ?? ""));
		await page.waitForFunction(() => globalThis.document.querySelector("#pause").disabled && globalThis.document.querySelectorAll(".site.filling").length === 0);
		await page.waitForFunction(() => !globalThis.document.querySelector("#site-grid").hasAttribute("data-playing"));
		const grid = page.locator("#site-grid");
		const cell = grid.locator('[role="row"] > [role="gridcell"]').first();
		assert.equal(await grid.locator('[role="row"]').count(), 21);
		assert.equal(await grid.locator('[role="row"] > [role="gridcell"]').count(), 651);
		assert.equal(await grid.locator('[role="gridcell"][aria-pressed]').count(), 0);
		assert.notEqual(await cell.evaluate(tile => globalThis.getComputedStyle(tile).transitionDuration), "0s");
		assert.ok(await page.locator("#browser-benchmark").evaluate(element => element.getBoundingClientRect().top > globalThis.innerHeight));
		assert.equal(await page.evaluate(() => globalThis.unionBenchmarkAudit.prepared), 0, "No offscreen benchmark preparation");
		assert.equal(await progress(), "Waiting to enter view");

		// Start from a closed maze so a single step only changes one cell.
		// Avoid scrolling the benchmark into view while exercising the controls.
		await page.locator("#apply-seed").evaluate(button => button.click());
		await page.waitForFunction(() => !globalThis.document.querySelector("#site-grid .site.active"));
		await grid.evaluate(element => {
			const audit = globalThis.unionBenchmarkAudit;
			audit.relabeled = 0;
			const observer = new globalThis.MutationObserver(records => {
				audit.relabeled += records.length;
				observer.disconnect();
			});
			observer.observe(element, { subtree: true, attributes: true, attributeFilter: ["aria-label"] });
		});
		await page.locator("#step").evaluate(button => button.click());
		await page.waitForFunction(() => globalThis.unionBenchmarkAudit.relabeled > 0);
		const relabeled = await page.evaluate(() => globalThis.unionBenchmarkAudit.relabeled);
		assert.equal(relabeled, 1, "One opening should not relabel the whole board");
		await page.locator("#reset").evaluate(button => button.click());
		await page.waitForFunction(() => globalThis.document.querySelector("#site-grid").hasAttribute("data-playing"));
		assert.equal(await cell.evaluate(tile => globalThis.getComputedStyle(tile).transitionDuration), "0s");
		await page.locator("#browser-benchmark").scrollIntoViewIfNeeded();
		await page.waitForFunction(() => globalThis.document.querySelector("[data-benchmark-progress]").textContent === "Waiting for demo to settle");
		assert.equal(await page.evaluate(() => globalThis.unionBenchmarkAudit.prepared), 0, "Visible benchmark waits for the run and its fill animations");
		await page.waitForFunction(() => globalThis.unionBenchmarkAudit.calls > 0);
		assert.deepEqual(await page.evaluate(() => globalThis.unionBenchmarkAudit.firstPreparation), { running: false, filling: 0 });

		await page.evaluate(() => globalThis.scrollTo(0, 0));
		await page.waitForFunction(() => globalThis.document.querySelector("[data-benchmark-progress]").textContent === "Waiting to enter view");
		const beforeRun = await page.evaluate(() => globalThis.unionBenchmarkAudit.calls);
		await page.locator("#reset").click();
		await page.waitForTimeout(300);
		assert.equal(await page.evaluate(() => globalThis.unionBenchmarkAudit.calls), beforeRun, "Scrolling away and re-running the demo suspends measurements");
		await page.locator("#browser-benchmark").scrollIntoViewIfNeeded();
		await page.waitForFunction(() => /^Completed/u.test(globalThis.document.querySelector("[data-benchmark-progress]").textContent), null, { timeout: 120000 });
		assert.match(await page.locator("[data-benchmark-summary]").textContent(), /^100 checked partitions agreed/u);
		assert.equal(await page.locator(".benchmark-bar").count(), 10);
		assert.equal(await page.evaluate(() => globalThis.unionBenchmarkAudit.concurrent), 0, "No prepared benchmark calls overlap a demo run");
		await observeExit(page);
		await page.locator('.site-links a[href$="/docs/"]').click();
		await page.waitForURL(new URL("docs/", base).href);
		const finished = (await exitSnapshot(page)).union;
		assert.equal(finished.released, finished.prepared);
		assert.deepEqual(errors, []);
		return { status: "passed", ...finished, checks: ["offscreen preparation", "animation settling", "scroll suspension", "demo rerun priority", "100 fresh samples", "handle disposal"] };
	}
	finally
	{ await page.close(); }
};

if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
{
	const base = process.argv[2] ?? process.env.SITE_BASE_URL;
	assert.ok(base, "Pass the running site's base URL");
	for(const engine of (process.env.DEMO_BROWSERS ?? "chromium,firefox,webkit").split(","))
	{
		const browser = await { chromium, firefox, webkit }[engine].launch(engine === "chromium"
			? { executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium", args: ["--no-sandbox"] } : {});
		try
		{ console.log(JSON.stringify({ engine, ...await checkUnionFindBenchmarkScheduling(browser, base) })); }
		finally
		{ await browser.close(); }
	}
}

/**
 * Audit the SMGen site, no-script content, navigation, budgets, and pilot lifecycles.
 *
 * @file
 */

import { auditChecks } from "./audit-checks.mjs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { chromium, firefox, webkit } from "playwright";
import { startSiteServer } from "./serve.mjs";
import { demos, docPages, prerenderPaths } from "./registry.mjs";
import { featuredDemos } from "./demo-presentation.mjs";
import { checkSidebarScroll } from "./sidebar-browser-check.mjs";
import { checkSiteHeaders } from "./header-browser-check.mjs";
import { checkHeroNavigation } from "./hero-browser-check.mjs";
import { waitForWorkbench } from "./workbench-readiness.mjs";

const root = resolve(process.env.SITE_ARTIFACT_ROOT ?? "build/github-pages");
const presentation = process.env.PAGES_MODE === "presentation";
const identity = JSON.parse(await readFile(resolve(root, "build-identity.json"), "utf8"));
const server = await startSiteServer({ root, base: identity.siteBase });
const report = { createdAt: new Date().toISOString(), base: identity.siteBase, status: "running", engines: [], checks: [], performance: [] };
const output = resolve("build/react-site-audit", identity.siteBase === "/" ? "root" : "prefixed");
const execute = promisify(execFile);
const audit = auditChecks(report);
const checkedLinks = new Map();
await mkdir(output, { recursive: true });

/**
 * Follow rendered local links using the exact configured deployment prefix.
 *
 * @param {import('playwright').Page} page Statically rendered document.
 */
const checkLinks = async page => {
	const urls = await page.locator("a[href]").evaluateAll(links => links.map(link => link.href));
	for(const value of new Set(urls))
	{
		const url = new URL(value);
		if(url.origin !== new URL(server.url).origin) continue;
		assert.ok(url.href.startsWith(server.url), `${page.url()}: link escapes deployment prefix: ${value}`);
		const fragment = decodeURIComponent(url.hash.slice(1));
		url.hash = "";
		if(!checkedLinks.has(url.href)) checkedLinks.set(url.href, fetch(url).then(async response => {
			assert.equal(response.status, 200, `${page.url()}: broken link ${value}`);
			return { html: response.headers.get("content-type")?.includes("text/html"), text: await response.text() };
		}));
		const target = await checkedLinks.get(url.href);
		if(fragment && target.html) assert.ok(target.text.includes(`id="${fragment}"`), `Missing rendered fragment ${value}`);
	}
};

/**
 * Check rails across the viewport widths that previously exposed demo overflow.
 *
 * @param {import('playwright').Page} page Browser page to inspect.
 */
const checkLayout = async page => {
	for(const width of [320, 390, 768, 1440, 1920])
	{
		await page.setViewportSize({ width, height: 1000 });
		assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth),
			`${page.url()}: horizontal overflow at ${width}px`);
	}
};

/**
 * Record fetched JavaScript gzip bytes and observational cold-load timing.
 *
 * @param {import('playwright').Browser} browser Isolated browser engine.
 * @param {string} route Canonical page path.
 * @param {string} engine Browser engine label.
 */
const measurePage = async (browser, route, engine) => {
	const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
	const requests = [];
	const scripts = new Map();
	const errors = [];
	page.on("request", request => requests.push(request.url()));
	page.on("pageerror", error => errors.push(error.message));
	page.on("response", response => {
		if(/\.(?:m?js)(?:\?|$)/u.test(response.url())) scripts.set(response.url(), response.body());
	});
	await page.addInitScript(() => {
		globalThis.siteLongTasks = [];
		if(globalThis.PerformanceObserver.supportedEntryTypes.includes("longtask"))
			new globalThis.PerformanceObserver(list => globalThis.siteLongTasks.push(...list.getEntries().map(entry => entry.duration))).observe({ type: "longtask", buffered: true });
	});
	try
	{
		await page.goto(server.url + route.slice(1));
		await page.waitForFunction(() => globalThis.performance.getEntriesByName("site-ready").length > 0);
		await page.locator("main h1").waitFor();
		assert.deepEqual(errors, [], `${engine}/${route}: initialization errors`);
		assert.equal(requests.some(url => /\.wasm(?:\?|$)|\/runtime\/|benchmark-workload/u.test(url)), false,
			`${route}: prose must not request an algorithm runtime`);
		assert.equal(requests.some(url => /(?:search-index\.json|search\.bin|assets\/search\.mjs)/u.test(url)), false, "Search index loads only on use");
		const javascriptGzipBytes = (await Promise.all(scripts.values())).reduce((sum, bytes) => sum + gzipSync(bytes).length, 0);
		// Only navigation and link helpers run before the reader uses search.
		const javascriptBudgetBytes = 8 * 1024;
		const timing = await page.evaluate(() => ({
			readyMs: globalThis.performance.getEntriesByName("site-ready")[0].startTime
			, domContentLoadedMs: globalThis.performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd
			, longTasks: globalThis.siteLongTasks
		}));
		report.performance.push({ engine, route, javascriptGzipBytes, javascriptBudgetBytes, ...timing });
		await checkLayout(page);
		if(engine === "chromium" && !presentation)
		{
			const name = route.replaceAll("/", "-");
			for(const width of [390, 1440])
			{
				await page.setViewportSize({ width, height: 1000 });
				await page.screenshot({ path: resolve(output, `${name}-${width}.png`) });
			}
		}
	}
	finally
	{ await page.close(); }
};

try
{
	for(const engine of (process.env.SITE_BROWSERS ?? "chromium").split(","))
	{
		const type = { chromium, firefox, webkit }[engine];
		assert.ok(type, `Unknown browser ${engine}`);
		let executablePath;
		if(engine === "chromium")
		{
			executablePath = process.env.CHROMIUM_PATH;
			if(!executablePath)
			{
				try
				{ await access("/usr/bin/chromium"); executablePath = "/usr/bin/chromium"; }
				catch
				{ executablePath = chromium.executablePath(); }
			}
		}
		const browser = await type.launch({ executablePath, headless: true, args: engine === "chromium" ? ["--no-sandbox"] : [] });
		try
		{
			report.engines.push({ engine, version: browser.version() });
			await audit.check(engine, "Headers", async () => {
				const headerChecks = await checkSiteHeaders(browser, server.url);
				report.checks.push({ engine, headerChecks, status: "passed" });
			});
			await audit.check(engine, "Sidebar", async () => {
				const sidebarChecks = await checkSidebarScroll(browser, server.url);
				report.checks.push({ engine, sidebarChecks, status: "passed" });
			});
			await audit.check(engine, "Static links", async () => {
				const noScript = await browser.newPage({ javaScriptEnabled: false });
				for(const path of prerenderPaths)
					await audit.check(engine, "Static: " + path, async () => {
						const response = await noScript.goto(server.url + path.slice(1));
						assert.equal(response.status(), 200, `${path}: direct static load`);
						assert.equal(await noScript.locator("main h1").count(), 1, `${path}: one visible static heading`);
						assert.equal(await noScript.locator("main h1").isVisible(), true, `${path}: guide must not require streaming scripts`);
						assert.doesNotMatch(await noScript.locator("main").innerText(), /Loading guide/u);
						const guide = docPages.find(entry => entry.route === path && entry.source);
						if(guide && !guide.legacy) assert.ok((await noScript.locator("main").innerText()).length > 500, `${path}: complete guide`);
						await checkLinks(noScript);
						if(path === "/") assert.equal(await noScript.locator(".demo-card").count(), featuredDemos.length);
						if(path === "/demos/") assert.equal(await noScript.locator(".demo-card").count(), demos.length);
						if(path === "/docs/lean/first-component/") assert.ok(await noScript.locator("pre code").count() > 0);
					});
				const missing = await noScript.goto(server.url + "there-is-no-such-guide/");
				assert.equal(missing.status(), 404);
				assert.match(await noScript.locator("h1").innerText(), /no page/u);
				await noScript.close();
			});
			for(const path of ["/", ...docPages.map(entry => entry.route)])
				await audit.check(engine, path, () => measurePage(browser, path, engine));
			await audit.check(engine, "JS budget", async () => {
				const overBudget = report.performance
					.filter(entry => entry.engine === engine && entry.javascriptGzipBytes > entry.javascriptBudgetBytes)
					.map(entry => `${entry.route}: ${entry.javascriptGzipBytes} bytes exceed ${entry.javascriptBudgetBytes / 1024} KiB`);
				assert.equal(overBudget.length, 0, `${engine} JS budget exceeded:\n${overBudget.join("\n")}`);
			});

			await audit.check(engine, "Pending hero download", () => checkHeroNavigation(browser, server.url));
			await audit.check(engine, "Navigation", async () => {
				const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
				try
				{
					const errors = [];
					const modelRequests = [];
					page.on("request", request => {
						if(/\/(?:hero-model\.mjs|lean-bridge\.glb)$/u.test(request.url())) modelRequests.push(request.url());
					});
					page.on("pageerror", error => errors.push(error.message));
					await page.goto(server.url);
					await page.waitForFunction(() => globalThis.performance.getEntriesByName("site-ready").length > 0);
					await page.evaluate(() => { globalThis.siteDocumentMarker = "same-document"; });
					await page.locator('.site-links a[href$="/docs/"]').click();
					assert.deepEqual(modelRequests, [], "Following a header link must not start the hero renderer");
					await page.locator('.docs-sidebar a[href$="/docs/lean/"]').click();
					await page.waitForURL("**/docs/lean/");
					assert.equal(await page.evaluate(() => globalThis.siteDocumentMarker), undefined, "Docs use static navigation");
					await page.goBack();
					assert.ok(page.url().endsWith("/docs/"));
					await page.goForward();
					await page.locator("main h1").waitFor();
					await page.locator("#doc-search").fill("ABI");
					await page.locator(".search-results a").first().waitFor();
					assert.ok(await page.locator(".search-results a").count() > 0);
					const outline = page.locator(".doc-outline a").first();
					await outline.click();
					assert.ok(new URL(page.url()).hash.length > 1);
					await page.reload();
					assert.ok(new URL(page.url()).hash.length > 1, "Deep fragments survive reload");
					await page.evaluate(() => { globalThis.siteDocumentMarker = "same-document"; });
					await page.setViewportSize({ width: 390, height: 850 });
					await page.locator(".mobile-navigation summary").click();
					await page.locator('.mobile-navigation a[href$="/demos/"]').click();
					await page.waitForURL("**/demos/");
					await page.waitForFunction(() => !globalThis.document.querySelector(".mobile-navigation").open);
					assert.equal(await page.locator(".mobile-navigation").getAttribute("open"), null);
					await page.locator('.gallery-search input').fill("Myers");
					assert.equal(await page.locator(".demo-card:visible").count(), 1);
					await page.locator(".demo-card:visible a").click();
					await page.waitForFunction(() => globalThis.document.querySelector("#runtime-status")?.textContent.includes("ready"));
					assert.equal(await page.evaluate(() => globalThis.siteDocumentMarker), undefined, "Myers gallery link uses static navigation");
					assert.equal(await page.locator(".site-header").count(), 1);
					assert.equal(await page.locator(".portfolio-nav").count(), 0, "No double demo shell");
					await checkLayout(page);
					await page.screenshot({ path: resolve(output, `${engine}-myers-desktop.png`), fullPage: true });
					for(const demo of demos.filter(entry => entry.renderingMode === "react"))
					{
						await page.goto(server.url + demo.entrypoint + "?from=legacy#main-content");
						await page.waitForURL(server.url + demo.canonicalPage.slice(1) + "?from=legacy#main-content");
						await waitForWorkbench(page, demo.slug);
						assert.equal(await page.locator(".site-header").count(), 1);
						assert.equal(await page.locator(".portfolio-nav").count(), 0);
						await checkLayout(page);
					}
					assert.deepEqual(errors, [], `${engine}: static navigation errors`);
				}
				finally
				{ await page.close(); }
				report.checks.push({ engine, staticRoutes: prerenderPaths.length, status: "passed" });
				console.log(`PASS ${engine}: search, history, gallery, alias, layout`);
			});
			if(engine === "chromium")
			{
				const scripts = presentation ? ["site/search-browser-check.mjs", "site/docs-browser-check.mjs"] : [
					"site/myers-browser-check.mjs", "site/proof-browser-check.mjs"
					, "site/search-browser-check.mjs", "site/performance-check.mjs"
					, "site/graph-browser-check.mjs"
					, "site/workbench-browser-check.mjs"
					, "site/workbench-recovery-check.mjs"
					, "site/docs-browser-check.mjs"
				];
				for(const script of scripts)
				{
					await audit.check(engine, script, async () => {
						const result = await execute(process.execPath, [resolve(script), server.url], {
							timeout: /\/(?:workbench|docs)-browser-check/u.test(script) ? 600000 : 180000
							, env: { ...process.env, CHROMIUM_PATH: executablePath }
						});
						process.stdout.write(result.stdout);
						report.checks.push({ engine, script, status: "passed" });
					});
				}
			}
		}
		finally
		{ await browser.close(); }
	}
	audit.finish();
	report.status = "passed";
}
catch(error)
{
	report.status = "failed";
	report.error = error.message;
	throw error;
}
finally
{
	const name = process.env.PAGES_AUDIT_ENGINE ? `report-${report.engines[0]?.engine}.json` : "report.json";
	await writeFile(resolve(output, name), `${JSON.stringify(report, null, 2)}\n`);
	await server.close();
}

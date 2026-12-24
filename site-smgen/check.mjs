/** @file Exercise the static site without running the old React dev server. */
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { auditChecks } from '../site/audit-checks.mjs';
import { openBrowser } from './browser.mjs';
import { scenarios } from './l4yaml/scenarios.mjs';
import { checkKeys } from '../integrations/l4yaml/check-keys.mjs';
import { docPages, demos, demoGroups } from '../site/registry.mjs';
import { featuredDemos } from '../site/demo-presentation.mjs';
import { startPreview } from './serve.mjs';
import { checkIndexes, checkMetadata, checkStaticPages } from './check-discovery.mjs';
import { checkLinks } from './check-links.mjs';
import { checkCorpus, checkRetry } from './check-search.mjs';
import { checkAssistant } from './check-assistant.mjs';
import { checkTheme } from './check-theme.mjs';
import { waitForWorkbench } from '../site/workbench-readiness.mjs';
import { checkLab } from './check-labs.mjs';
import { verifyPagesInventory } from '../scripts/package-pages-artifact.mjs';
import { typeEvidenceForms, typeEvidenceFragment, typeEvidencePath, typeGuideProfiles } from '../scripts/generate-type-docs.mjs';

const root = resolve(process.env.SITE_ARTIFACT_ROOT ?? import.meta.dirname + '/dist');
const identity = JSON.parse(await readFile(root + '/build-identity.json'));
if(identity.sourceState === 'clean') await verifyPagesInventory(root, identity.commit);
const audit = auditChecks({ checks: [] });
const check = (name, run) => audit.check('SMGen', name, run);
await check('Search corpus', () => checkCorpus(root));
const browser = await openBrowser();
const server = await startPreview(identity.siteBase, 0, root);
const url = route => server.url + route.slice(1);
const errors = [];
try
{
	for(const path of ['/no/such/guide/', '/missing.html'])
		await check(path, async () => {
			const missing = await fetch(url(path));
			assert.equal(missing.status, 404);
			assert.equal(await missing.text(), await readFile(root + '/404.html', 'utf8'));
		});
	await check('Links', () => checkLinks(browser, server.url));
	await check('Retry', () => checkRetry(browser, server.url));
	await check('Assistant', () => checkAssistant(browser, server.url, root, identity));
	await check('Theme', () => checkTheme(browser, server.url));
	const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
	await check('Static search results', () => checkStaticPages(page, root, identity.siteBase));
	const scripts = new Set();
	const requests = [];
	page.on('pageerror', error => errors.push(error.message));
	page.on('request', request => {
		requests.push(request.url());
		if(request.resourceType() === 'script') scripts.add(request.url());
	});
	page.on('response', response => {
		if(response.status() >= 400) errors.push(response.status() + ' ' + response.url());
	});
	const scriptBytes = async script => gzipSync(Buffer.from(await (await fetch(script)).arrayBuffer())).length;
	let dates;
	await check('Discovery indexes', async () => {
		await page.goto(server.url);
		dates = await checkIndexes(page, identity.siteBase);
	});
	const metadata = () => dates && check('Metadata: ' + page.url(), () => checkMetadata(page, dates));
	await check('Homepage', async () => {
		let homeBytes = 0;
		for(const script of scripts) homeBytes += await scriptBytes(script);
		console.log('Home:', homeBytes, 'gzip bytes of initial JS');
		assert(homeBytes <= 8 * 1024, 'Initial scripts exceed the 8 KiB home budget');
		const hero = page.locator('.hero-model');
		const poster = () => hero.evaluate(node => globalThis.getComputedStyle(node).backgroundImage);
		assert.match(await poster(), /lean-bridge-(dark|light)\.webp/);
		await page.setViewportSize({ width: 390, height: 900 });
		await page.mouse.move(200, 100);
		assert(!await hero.isVisible());
		assert(!await page.locator('.hero-quote').isVisible());
		await page.setViewportSize({ width: 1600, height: 900 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.mouse.move(1000, 300);
		assert(!requests.some(path => /hero-model\.mjs|lean-bridge\.glb/.test(path)));
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.mouse.move(1050, 300);
		await page.waitForFunction(() => ['model', 'picture'].includes(globalThis.document.querySelector('.hero-model')?.dataset.state));
		if(await hero.getAttribute('data-state') === 'model') assert(await hero.locator('canvas').isVisible());
		else assert.match(await poster(), /lean-bridge-(dark|light)\.webp/);
		await metadata();
		assert.equal(await page.locator('.demo-card').count(), featuredDemos.length);
		assert.equal(await page.locator('section.home-steps .value-steps > li').count(), 3);
		const caption = page.locator('.hero-quote summary');
		const steps = page.locator('.home-steps');
		const top = () => steps.evaluate(node => node.getBoundingClientRect().top + globalThis.scrollY);
		const before = await top();
		await caption.click();
		assert(await page.locator('.hero-quote p').isVisible());
		assert.equal(await top(), before);
		await caption.click();
		assert.match(await page.locator('.value-example').innerText(), /callNat\(1n << 100n/u);
		const shot = page.locator('.home-proofs + .editor-example .editor-shot:visible');
		assert.equal(await page.locator('.editor-example .concept-links a:last-child').evaluate(link => link.href),
			url('/docs/consume/') + '#choose-your-language');
		assert.equal(await shot.getAttribute('aria-haspopup'), 'dialog');
		await shot.scrollIntoViewIfNeeded();
		const dimensions = await shot.locator('img').evaluate(async image => {
			await image.decode();
			return [image.naturalWidth, image.naturalHeight, image.currentSrc === image.parentElement.href];
		});
		assert.deepEqual(dimensions, [1380, 696, true]);
		for(const theme of ['light', 'dark'])
		{
			await page.emulateMedia({ colorScheme: theme });
			await page.locator('.editor-shot[data-shot="' + theme + '"]').waitFor();
			assert.equal(await shot.count(), 1);
			assert(await shot.locator('img').evaluate(async image => {
				await image.decode();
				return image.naturalWidth === 1380 && image.currentSrc === image.parentElement.href;
			}));
			await shot.focus();
			await page.keyboard.press('Enter');
			const dialog = page.getByRole('dialog', { name: 'Full-size image' });
			await dialog.waitFor();
			assert.equal(await dialog.locator('img').getAttribute('src'), await shot.evaluate(link => link.href));
			await dialog.getByRole('button', { name: 'Actual size' }).click();
			assert.equal(await dialog.locator('img').evaluate(image => image.width), 1380);
			if(theme === 'light') await page.keyboard.press('Escape');
			else await dialog.getByRole('button', { name: 'Close image' }).click();
			await dialog.waitFor({ state: 'hidden' });
			assert(await shot.evaluate(link => link === globalThis.document.activeElement));
		}
		const example = page.locator('.interval-example');
		assert.equal(await example.locator('a').evaluate(link => link.href), url('/docs/concepts/dependent-types/'));
		assert.match(await example.innerText(), /ordered : lo ≤ hi/);
		assert.match(await example.innerText(), /width\(\{ lo: 3n, hi: 10n \}\)/);
		for(const id of ['start-title', 'gallery-title'])
			assert.equal(await page.locator('section[aria-labelledby="' + id + '"] h2#' + id).count(), 1);
	});
	await check('Documentation image viewer', async () => {
		await page.goto(url('/docs/consume/javascript-typescript/'));
		const link = page.locator('article a[data-lightbox]').first();
		await link.click();
		const dialog = page.getByRole('dialog', { name: 'Full-size image' });
		await dialog.waitFor();
		assert.equal(await dialog.locator('img').getAttribute('alt'), await link.locator('img').getAttribute('alt'));
		await page.mouse.click(2, 2);
		await dialog.waitFor({ state: 'hidden' });
		assert.equal(await page.context().pages().length, 1);
	});
	await check('404', async () => {
		await page.goto(url('/404/'));
		await metadata();
	});
	await check('Gallery', async () => {
		await page.goto(url('/demos/'));
		await metadata();
		assert.equal(await page.locator('.demo-card').count(), demos.length);
		assert.deepEqual(await page.locator('.demo-guides a').evaluateAll(nodes => nodes.map(node => node.href).sort()),
			docPages.filter(item => item.demoGuide).map(item => url(item.route)).sort());
		assert.equal(await page.locator('.demo-group').count(), demoGroups.length);
		for(const card of await page.locator('.demo-card img').all())
		{
			// Thumbnails load lazily, so bring each one into view before measuring it.
			await card.scrollIntoViewIfNeeded();
			const size = await card.evaluate(image => image.decode().then(() => [image.naturalWidth, image.naturalHeight]));
			assert.deepEqual(size, [640, 360], await card.getAttribute('src'));
		}
		assert.equal(await page.locator('[data-filter="package"], .card-kind').count(), 0);
		const category = page.locator('.gallery-filters [data-filter]:not([data-filter=""])').first();
		await category.click();
		const group = await category.getAttribute('data-filter');
		assert.equal(await page.locator('.demo-card:visible').count(), demos.filter(d => d.group === group).length);
		await page.locator('.gallery-filters [data-filter=""]').click();
		await page.locator('.gallery-search input').fill('Dijkstra shortest path');
		assert.equal(await page.locator('.demo-card:visible').count(), 1);
		assert.equal(await page.locator('.demo-group:visible').count(), 1);
		assert.equal(await page.locator('.gallery-example:visible').count(), 0);
		await page.locator('.gallery-search input').fill('YAML');
		assert.equal(await page.locator('.empty-gallery:visible').count(), 0);
		assert.equal(await page.locator('.gallery-example:visible a').evaluate(a => a.href),
			url('/docs/concepts/adoption/') + '#try-l4yaml');
		// The search also finds the YAML demo, the one card that matches.
		assert.equal(await page.locator('.demo-card:visible a').evaluate(a => a.href), url('/demos/lean-yaml/'));
	});
	const evidence = docPages.find(guide => guide.source === typeEvidencePath);
	const targets = new Set();
	for(const { route, legacy, source, demoGuide } of docPages)
	{
		await check(route, async () => {
			await page.goto(url(route));
			await metadata();
			assert.equal(await page.locator('main article h1').count(), 1, route);
			assert.equal(await page.locator('.docs-sidebar [aria-current]').count(), legacy || demoGuide ? 0 : 1, route);
			if(demoGuide) assert.equal(await page.locator('.docs-sidebar a[href$="' + route + '"]').count(), 0);
			if(Object.hasOwn(typeGuideProfiles, source))
			{
				const links = await page.locator('article table a').filter({ hasText: /^Tested scope$/ })
					.evaluateAll(items => items.map(item => item.href));
				const expected = Object.keys(typeEvidenceForms).map(shape =>
					url(evidence.route) + '#' + typeEvidenceFragment(shape, source));
				assert.deepEqual(links.sort(), expected.sort(), route);
				for(const href of links) targets.add(new URL(href).hash);
			}
			for(const width of [390, 1150, 1600])
			{
				await page.setViewportSize({ width, height: 900 });
				const ok = await page.evaluate(() => {
					const layout = globalThis.document.querySelector('.docs-layout');
					const outline = layout.querySelector('.doc-outline').getBoundingClientRect();
					const article = layout.querySelector('article').getBoundingClientRect();
					const edge = outline.width ? outline.left - parseFloat(globalThis.getComputedStyle(layout).columnGap)
						: layout.getBoundingClientRect().right;
					return globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth && Math.abs(article.right - edge) < 1;
				});
				assert(ok, route + ' at width ' + width);
			}
		});
	}
	await check('Evidence links', async () => {
		assert.equal(targets.size, Object.keys(typeGuideProfiles).length * Object.keys(typeEvidenceForms).length);
		await page.goto(url(evidence.route));
		for(const target of targets) assert.equal(await page.locator('article h3' + target).count(), 1, target);
	});
	await check('Compare installed packages', async () => {
		await page.goto(url('/docs/concepts/benchmarks/'));
		const snapshot = await page.locator('article a[href$="benchmark-runs.json"]').evaluate(link => link.href);
		assert.equal(snapshot, url('/benchmark-runs.json'));
		assert.equal((await (await fetch(snapshot)).json()).runs.length, 3);
		assert.equal(await page.locator('.run-comparison').count(), 2);
		for(const [choice, count] of [['one', 1], ['two', 2], ['all', 3]])
		{
			await page.locator('.run-picker [value="' + choice + '"]').check();
			assert.equal(await page.locator('.run-comparison tbody tr:first-child td:visible').count(), 2 * count);
		}
	});
	await check('Guide scripts', async () => {
		assert(!requests.some(path => /search-index\.json|search\.bin|\.wasm/.test(path)));
		let bytes = 0;
		for(const script of scripts)
		{
			assert.match(script, /\/(?:assets\/(?:links|navigation|gallery-filter|hero|hero-model|constraints\/mount)\.mjs|__smgen-assistant\/loader\.js)$/);
			// The gallery filter and the home page's poster and model aren't guide scripts.
			if(/\/assets\/(?:gallery-filter|hero|hero-model)\.mjs$/.test(script)) continue;
			bytes += await scriptBytes(script);
		}
		console.log(docPages.length, 'guides, three widths;', bytes, 'gzip bytes of guide JS');
		assert(bytes <= 8 * 1024, 'Initial scripts exceed the 8 KiB guide budget');
	});
	await check('Search and sidebar', async () => {
		await page.goto(url(evidence.route));
		const input = page.locator('#doc-search');
		const index = url('/search.bin');
		await Promise.all([
			page.waitForRequest(index), page.waitForRequest(url('/assets/search.mjs'))
			, input.focus()
		]);
		await input.fill('Java');
		await input.fill('C++');
		await page.locator('.search-results a').first().waitFor();
		assert.equal(requests.filter(path => path === index).length, 1);
		assert.equal(await page.locator('.search-results a').first().evaluate(link => link.href), url('/docs/consume/cpp/'));
		await page.locator('#doc-search').fill('');
		await page.locator('.search-results a').waitFor({ state: 'detached' });
		const saved = await page.locator('.docs-sidebar').evaluate(el => el.scrollTop = 240);
		await page.waitForFunction(() => globalThis.document.querySelector('.docs-sidebar').scrollTop === 240);
		await page.reload();
		assert.equal(await page.locator('.docs-sidebar').evaluate(el => el.scrollTop), saved);
	});
	await check('No JavaScript', async () => {
		const plain = await browser.newPage({ javaScriptEnabled: false });
		await plain.goto(url('/docs/lean/export-decisions/'));
		assert(await plain.locator('article pre.shiki').count() > 0);
		assert(await plain.locator('.doc-navigation nav').isVisible());
		await plain.locator('.site-footer').getByRole('link', { name: 'Roadmap' }).click();
		assert.equal(plain.url(), url('/roadmap/'));
		assert.equal(await plain.locator('article h1').innerText(), 'Roadmap');
		await plain.close();
	});
	await check('Page errors', () => assert.deepEqual(errors.splice(0), []));
	await check('L4YAML', async () => {
		const lab = await browser.newPage({ viewport: { width: 320, height: 800 } });
		try
		{
			const binaries = [];
			lab.on('request', r => { if(r.url().endsWith('.wasm')) binaries.push(r.url()); });
			await lab.goto(url('/docs/concepts/adoption/') + '#try-l4yaml');
			assert.match(await lab.locator('article').innerText(), /from "@lean-bridge\/l4yaml"/);
			const panel = lab.locator('.yaml-lab');
			await panel.locator('.yaml-start').waitFor();
			assert.deepEqual(binaries, []);
			await panel.locator('.yaml-start').click();
			const answers = JSON.parse(await readFile(new URL('./l4yaml/expected.json', import.meta.url)));
			for(const { title, variants } of scenarios)
			{
				await panel.getByRole('button', { name: title, exact: true }).click();
				for(const [label, input] of variants)
				{
					const [state, value] = answers.shift();
					await panel.getByRole('button', { name: label, exact: true }).click();
					await lab.locator('.yaml-lab[data-state="' + state + '"]').waitFor();
					assert.equal(await panel.locator('pre').first().textContent(), input);
					assert.equal(await panel.locator('pre').last().textContent(), value);
					assert(await lab.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
				}
			}
			assert.equal(answers.length, 0);
			const moduleUrl = url('/assets/constraints/lean-yaml-pilot/runtime/lean-yaml-pilot.mjs');
			await checkKeys(input => lab.evaluate(async ({ path, text }) => {
				const { normalize } = await import(path);
				return normalize(text);
			}, { path: moduleUrl, text: input }));
			assert.equal(new Set(binaries).size, 2);
			await lab.route('**/lean-yaml-pilot.mjs', route => route.abort());
			await lab.reload();
			await panel.locator('.yaml-start').click();
			await panel.getByText('Unavailable', { exact: true }).waitFor();
			assert.equal(await panel.locator('pre').last().textContent(), '');
		} finally
		{
			await lab.close();
		}
	});
	await check('Checked inputs', async () => {
		const lab = await browser.newPage({ viewport: { width: 390, height: 844 } });
		try
		{
			const binaries = [];
			lab.on('request', r => { if(r.url().endsWith('.wasm')) binaries.push(r.url()); });
			await lab.goto(url('/docs/verified-data/'));
			const form = lab.locator('.constraint-lab');
			const result = form.locator('output');
			await form.locator('[name="credits"]').fill('-1');
			await form.locator('[type="submit"]').click();
			await form.locator('[data-state="invalid"]').waitFor();
			assert.equal(binaries.length, 0);
			for(const [label, answer] of [
				['Journal', '100¢']
				, ['Budget', '100¢']
				, ['Interval', '7']
				, ['Percentage', '35%']
				, ['Triple', '10']
			]){
				await form.getByRole('button', { name: label, exact: true }).click();
				await form.locator('[name="invalid"]').click();
				await form.locator('[data-state="rejected"]').waitFor();
				await form.locator('[name="valid"]').click();
				await form.locator('[type="submit"]').click();
				await form.locator('[data-state="accepted"]').waitFor();
				assert((await result.innerText()).endsWith(': ' + answer + '.'), label);
			}
			assert.equal(binaries.length, 2);
		} finally
		{
			await lab.close();
		}
	});
	await check('Controller retry', async () => {
		const retry = await browser.newPage();
		try
		{
			await retry.route(url('/lean-union-find/workbench.mjs'), route => route.abort(), { times: 1 });
			await retry.goto(url('/demos/lean-union-find/'));
			await retry.getByRole('button', { name: 'Retry workbench' }).click();
			await waitForWorkbench(retry, 'lean-union-find');
			assert.equal(await retry.locator('.workbench-error').count(), 0);
			assert.equal(await retry.locator('[data-controller-base]').count(), 1);
		}
		finally
		{
			await retry.close();
		}
	});
	for(const { slug, canonicalPage, packageAdapter, library } of demos)
	{
		await check(slug, async () => {
			requests.length = 0;
			scripts.clear();
			await page.goto(url(canonicalPage));
			await metadata();
			await waitForWorkbench(page, slug);
			if(await page.locator('[data-controller-base]').count())
			{
				// Count the site shell and controller loader, excluding algorithm
				// modules and the shared runtime. Eager React alone exceeds this.
				let bytes = 0;
				for(const script of scripts)
					if(script.startsWith(url('/assets/')) || script.startsWith(url('/__smgen-assistant/')))
						bytes += await scriptBytes(script);
				assert(bytes <= 18 * 1024, slug + ': initial UI scripts exceed 18 KiB gzip: ' + bytes);
			}
			const preloads = await page.evaluate(() => {
				const pending = globalThis.document.querySelector('#workbench-wasm')?.content.children ?? [];
				const started = globalThis.document.head.querySelectorAll('link[rel=preload][type="application/wasm"]');
				return [...pending, ...started].map(link => new URL(link.getAttribute('href'), globalThis.location.href).href);
			});
			// Backoff and YAML load their packages in a worker, so the page preloads no Wasm for them.
			assert.equal(preloads.length, slug === 'lean-backoff' || slug === 'lean-yaml' ? 0 : 2, slug);
			for(const binary of preloads)
				assert.equal(requests.filter(path => path === binary).length, 1, slug + ': load once: ' + binary);
			assert(!requests.some(path => path.endsWith('.lean')), slug + ': sources stay offscreen until requested');
			await page.locator('#use-it').scrollIntoViewIfNeeded();
			await page.locator('#use-it .usage-receipt').waitFor();
			assert.match(await page.locator('#use-it [aria-label="Generated function declarations"]').innerText(), /\w+\(/);
			if(!packageAdapter || slug === 'lean-dijkstra' || slug === 'lean-topological-sort') await checkLab(page, slug);
			if(library)
			{
				const record = new URL('../demos/' + slug + '/runtime/package-info.json', import.meta.url);
				const { name } = JSON.parse(await readFile(record, 'utf8'));
				assert.equal(await page.locator('#use-it [data-package-name]').innerText(), name, slug);
				// A library's theorem is quoted from upstream at the pinned commit. The page has no audit to wait for.
				const proof = page.locator('.library-proof');
				await proof.scrollIntoViewIfNeeded();
				const theorem = await proof.locator('.proof-theorems code').innerText();
				assert(await proof.locator('.proof-code').first().innerText().then(source => source.includes(theorem)), slug);
				assert((await proof.locator('.source-toolbar a').first().getAttribute('href'))
					.startsWith(library.repository + '/blob/' + library.commit + '/'), slug);
				assert.equal(await page.locator('#audit-status, .browser-benchmark').count(), 0, slug);
			}
			else
			{
				await page.locator('#audit-status').scrollIntoViewIfNeeded();
				await page.locator('#audit-status.verified').waitFor({ timeout: 15000 });
			}
			assert(requests.some(path => path.includes(slug + '.wasm')), slug);
			console.log('Verified workbench and proof:', slug);
		});
		await check(slug + ' errors', () => assert.deepEqual(errors.splice(0), []));
	}

	await check('Without Web Crypto', async () => {
		// A loopback browser normally has Web Crypto even when a LAN preview does not.
		const lan = await browser.newPage();
		await lan.addInitScript(() => Object.defineProperty(globalThis.crypto, 'subtle', { value: undefined }));
		const ring = url('/demos/lean-ring/');
		await lan.goto(ring);
		await waitForWorkbench(lan, 'lean-ring');
		await lan.locator('#audit-status').scrollIntoViewIfNeeded();
		await lan.locator('#audit-status.verified').waitFor({ timeout: 15000 });
		await lan.route('**/lean-ring.wasm', async route => {
			const response = await route.fetch();
			const body = await response.body();
			body[body.length - 1] ^= 1;
			await route.fulfill({ response, body });
		});
		await lan.reload();
		await lan.locator('#runtime-status').filter({ hasText: 'Lean component integrity mismatch' }).waitFor();
		await lan.close();
		console.log('Without Web Crypto: verified proof and package; rejected changed Wasm');
	});
	audit.finish();
} finally
{
	await browser.close();
	await server.close();
}

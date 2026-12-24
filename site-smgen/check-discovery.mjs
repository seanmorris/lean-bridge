/** @file Test the discovery files and their page-level links in a real browser. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { docPages, demos } from '../site/registry.mjs';

const current = docPages.filter(p => !p.legacy);
const publicPaths = ['/', '/demos/', ...current.map(p => p.route), ...demos.map(p => p.canonicalPage)];

/**
 * Inspect the unhydrated HTML, so JS cannot mask broken search results.
 *
 * @param page - Browser used only for its HTML parser.
 * @param root - Assembled site directory.
 * @param base - Deployment prefix.
 */
export async function checkStaticPages(page, root, base)
{
	const seen = { title: new Set(), description: new Set(), image: new Set() };
	const legacy = docPages.filter(p => p.legacy).map(p => base + p.route.slice(1));
	const problems = [];
	for(const route of publicPaths)
	{
		try
		{
			const html = await readFile(root + route + 'index.html', 'utf8');
			const data = await page.evaluate(({ html, legacy, route, base }) => {
				const doc = new globalThis.DOMParser().parseFromString(html, 'text/html');
				const text = selector => doc.querySelector(selector)?.textContent;
				const retired = Array.from(doc.links).filter(link => {
					const url = new URL(link.getAttribute('href'), 'https://seanmorris.github.io' + base + route.slice(1));
					return url.origin === 'https://seanmorris.github.io' && legacy.includes(url.pathname);
				});
				return {
					title: doc.title, headings: doc.querySelectorAll('h1').length
					, description: doc.querySelector('meta[name=description]')?.content
					, image: doc.querySelector('meta[property="og:image"]')?.content
					, social: doc.querySelector('meta[property="og:title"]')?.content
					, retired: retired.map(a => a.getAttribute('href'))
					, example: text('[aria-label="Example caller"]')
					, types: text('[aria-label="All generated TypeScript declarations"]')
					// A library page has no proof file of its own. It quotes its upstream theorem in numbered lines.
					, proof: text('#proof-code')
						?? Array.from(doc.querySelectorAll('.library-proof .proof-code .line-source'), line => line.textContent).join('\n')
					, related: doc.querySelector('.algorithm-notes a:last-child')?.getAttribute('href')
				};
			}, { html, route, legacy, base });
			for(const [field, values] of Object.entries(seen))
			{
				assert(data[field] && !values.has(data[field]), 'Missing or duplicate ' + field);
				values.add(data[field]);
			}
			assert.equal(data.headings, 1);
			assert.equal(data.title, data.social);
			assert.deepEqual(data.retired, []);
			const image = new URL(data.image);
			assert(image.pathname.startsWith(base + 'assets/'));
			const card = await readFile(root + '/' + image.pathname.slice(base.length));
			assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630]);
			const demo = demos.find(d => d.canonicalPage === route);
			if(demo)
			{
				const dir = root + '/' + demo.slug + '/';
				assert.equal(data.example, await readFile(dir + 'example.mjs', 'utf8'));
				assert.equal(data.types, JSON.parse(await readFile(dir + 'runtime/package-info.json')).types);
				assert.match(data.proof, /\btheorem\b/u);
				assert(demos.some(d => d !== demo && base + d.canonicalPage.slice(1) === data.related));
			}
		} catch(error)
		{
			problems.push(route + ': ' + error.message);
		}
	}
	assert.deepEqual(problems, []);
}

/**
 * Read public files using their actual response types and the browser's XML parser.
 *
 * @param page - Browser tab at the site root.
 * @param base - Active URL prefix.
 */
export async function checkIndexes(page, base)
{
	const published = 'https://seanmorris.github.io' + base;
	const expected = publicPaths.map(route => published + route.slice(1)).sort();
	const indexes = await page.evaluate(async () => {
		const read = async (path, type) => {
			const result = await globalThis.fetch(path);
			if(!result.ok || !result.headers.get('content-type')?.includes(type)) throw new Error(path);
			return result.text();
		};
		const xml = async path => {
			const parsed = new globalThis.DOMParser().parseFromString(await read(path, 'xml'), 'application/xml');
			if(parsed.querySelector('parsererror')) throw new Error(path);
			return parsed;
		};
		const map = await xml('sitemap.xml');
		const rss = await xml('rss.xml');
		const llms = await read('llms.txt', 'text/plain');
		const manual = await read('llms-full.txt', 'text/plain');
		const sources = Array.from(manual.matchAll(/^Source: <([^>]+)>$/gm), match => match[1]);
		const card = new globalThis.Image();
		card.src = 'assets/social.png';
		await card.decode();
		return {
			links: Array.from(map.querySelectorAll('loc'), el => el.textContent)
			, dates: Array.from(map.querySelectorAll('url'), el => [
				el.querySelector('loc').textContent
				, el.querySelector('lastmod')?.textContent
			])
			, items: Array.from(rss.querySelectorAll('item'), el => [
				el.querySelector('link').textContent
				, el.querySelector('pubDate').textContent
			])
			, llms, sources, size: [card.naturalWidth, card.naturalHeight]
		};
	});
	assert.deepEqual(indexes.size, [1200, 630]);
	assert.deepEqual(indexes.links.sort(), expected);
	const links = Array.from(indexes.llms.matchAll(/^- \[.+?\]\(([^)]+)\): .+$/gm), m => m[1]);
	assert.deepEqual(links.sort(), expected);
	assert.match(indexes.llms, /\]\(llms-full\.txt\)/);
	assert.deepEqual(indexes.sources, current.map(guide => published + guide.route.slice(1)));
	const dates = new Map(indexes.dates.filter(([, date]) => date));
	assert.equal(indexes.items.length, Math.min(20, dates.size));
	let last = Infinity;
	for(const [url, stamp] of indexes.items)
	{
		const date = new Date(stamp);
		assert(date.getTime() <= last, stamp);
		assert.equal(dates.get(url), date.toISOString().slice(0, 10), url);
		last = date.getTime();
	}
	console.log('Discovery:', expected.length, 'public routes;', indexes.items.length, 'RSS items');
	return dates;
}

/**
 * Match structured data to visible navigation, the page URL and sitemap date.
 *
 * @param page - Current browser tab.
 * @param dates - Dated entries from the generated sitemap.
 */
export async function checkMetadata(page, dates)
{
	const { pathname } = new URL(page.url());
	const data = await page.evaluate(() => {
		const find = selector => globalThis.document.head.querySelector(selector);
		const crumbs = globalThis.document.querySelectorAll('.breadcrumbs li');
		const base = globalThis.document.documentElement.dataset.siteBase;
		const wrongTarget = Array.from(globalThis.document.links).filter(link => {
			if(!/^https?:$/.test(link.protocol) || link.hasAttribute('download')) return false;
			const local = link.origin === globalThis.location.origin || link.origin === 'https://seanmorris.github.io';
			const filename = link.pathname.split('/').pop();
			if(local && link.hasAttribute('data-lightbox') && link.querySelector('img')?.src === link.href)
				return Boolean(link.target) || link.getAttribute('aria-haspopup') !== 'dialog';
			if(local && (!filename.includes('.') || /\.html?$/i.test(filename)))
				return link.target === '_blank';
			return link.target !== '_blank' || !link.relList.contains('noreferrer');
		}).map(link => link.href);
		return {
			base, wrongTarget, noindex: find('meta[name=robots]')?.content
			, canonical: find('link[rel=canonical]')?.href
			, description: find('meta[name=description]')?.content
			, ogUrl: find('meta[property="og:url"]')?.content
			, ogImage: find('meta[property="og:image"]')?.content
			, json: JSON.parse(find('script[type="application/ld+json"]')?.textContent ?? 'null')
			, discovery: ['sitemap', 'describedby', 'alternate'].map(rel =>
				find('link[rel=' + rel + ']').getAttribute('href'))
			, crumbs: Array.from(crumbs, el => [
				el.textContent
				, el.querySelector('a')?.getAttribute('href') ?? globalThis.location.pathname
			])
		};
	});
	const route = pathname.slice(data.base.length - 1);
	assert.deepEqual(data.wrongTarget, [], route + ': only external links and non-HTML files open a new tab');
	assert.deepEqual(data.discovery, ['sitemap.xml', 'llms.txt', 'rss.xml'].map(file => data.base + file));
	if(!publicPaths.includes(route))
	{
		assert.match(data.noindex, /noindex/);
		assert.equal(data.json, null);
		assert.equal(data.canonical, undefined);
		return;
	}
	const origin = 'https://seanmorris.github.io';
	const expected = origin + pathname;
	assert.equal(data.noindex, undefined);
	assert.equal(data.canonical, expected);
	assert.equal(data.ogUrl, expected);
	assert.equal(data.ogImage, data.json.image);
	assert(data.ogImage.startsWith(origin + data.base + 'assets/'));
	assert.equal(data.json.url, expected);
	assert(data.description);
	assert.equal(data.description, data.json.description);
	const date = data.json.dateModified;
	assert.equal(date && new Date(date).toISOString().slice(0, 10), dates.get(expected));
	if(route === '/') return;
	assert(data.crumbs.length >= 2, route);
	for(const [, path] of data.crumbs) assert(publicPaths.some(p => data.base + p.slice(1) === path), path);
	assert.deepEqual(data.json.breadcrumb.itemListElement.map(item => [item.name, item.item])
		, data.crumbs.map(([name, path]) => [name, origin + path]));
}

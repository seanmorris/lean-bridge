/** @file Test the discovery files and their page-level links in a real browser. */
import assert from 'node:assert/strict';
import { docPages, demos } from '../site/registry.mjs';

const current = docPages.filter(p => !p.legacy);
const publicPaths = ['/', '/demos/', ...current.map(p => p.route), ...demos.map(p => p.canonicalPage)];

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
	assert.equal(data.ogImage, origin + data.base + 'assets/social.png');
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

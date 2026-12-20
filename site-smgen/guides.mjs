/** @file Preserve public fragments and link provenance on Pandoc HTML. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseFragment, serialize } from 'parse5';
import { createHighlighter } from 'shiki';
import { docPages } from '../site/registry.mjs';
import { rewriteDocumentationLink, validateDocumentationAnchors } from '../scripts/generate-site-content.mjs';

const text = node => node.value ?? (node.childNodes ?? []).map(text).join('');
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const languages = [
	'sh', 'js', 'ts', 'tsx', 'html', 'json', 'lean', 'toml', 'php', 'python'
	, 'rust', 'c', 'cpp', 'csharp', 'java', 'kotlin', 'ruby', 'perl'
	, 'xml', 'cmake', 'wit', 'nix', 'ini'
];

/**
 * Check article links and build a guide outline.
 *
 * @param body - Rendered Markdown.
 * @param page - Registry entry.
 * @param options - Revision and tracked paths.
 * @param highlighter - Shared syntax highlighter.
 */
function processArticle(body, page, options, highlighter)
{
	const article = parseFragment(body);
	const headings = [];
	const links = [];
	const used = new Set();
	/**
	 * Process a single node and its children.
	 *
	 * @param node - HTML node.
	 */
	function visit(node)
	{
		if(node.tagName === 'a')
		{
			const href = node.attrs.find(a => a.name === 'href');
			if(href)
			{
				href.value = rewriteDocumentationLink(href.value, page, options);
				// Repository paths may have become GitHub links during rewriting.
				const external = /^https?:/i.test(href.value) && new URL(href.value).origin !== options.origin;
				if(external && !node.attrs.some(attr => attr.name === 'download'))
				{
					const rel = new Set(node.attrs.find(attr => attr.name === 'rel')?.value.split(/\s+/));
					rel.delete('opener');
					rel.add('noopener').add('noreferrer');
					node.attrs = node.attrs.filter(attr => attr.name !== 'target' && attr.name !== 'rel');
					node.attrs.push({ name: 'target', value: '_blank' }, { name: 'rel', value: [...rel].join(' ') });
				}
				links.push(href.value);
			}
		}
		if(node.tagName === 'img') throw new Error('Unreviewed image in ' + page.source);
		if(/^h[1-6]$/.test(node.tagName))
		{
			const title = text(node);
			// Match the existing public URLs, including duplicate heading suffixes.
			const stem = title.toLowerCase().replace(/[^\p{L}\p{N}_\-\s]/gu, '').replace(/\s/g, '-') || 'section';
			let id = stem;
			for(let i = 1; used.has(id); i++) id = stem + '-' + i;
			used.add(id);
			node.attrs = [{ name: 'id', value: id }];
			headings.push({ depth: Number(node.tagName[1]), id, text: title });
		}
		if(node.tagName === 'pre')
		{
			const language = node.attrs.find(a => a.name === 'class')?.value.split(' ')[0];
			const lang = highlighter.getLoadedLanguages().includes(language) ? language : 'text';
			const html = highlighter.codeToHtml(text(node), { lang, theme: 'github-dark-default' });
			Object.assign(node, parseFragment(html).childNodes[0]);
			return;
		}
		for(const child of node.childNodes ?? []) visit(child);
	}
	visit(article);
	assert.equal(headings.filter(h => h.depth === 1).length, 1, page.source);
	const outline = headings.filter(h => h.depth === 2)
		.map(h => '<a href="#' + h.id + '">' + escape(h.text) + '</a>').join('\n');
	return { headings, links, outline, body: serialize(article) };
}

/**
 * Build all outlines and validate the guide links.
 *
 * @param output - SMGen output directory.
 * @param pages - Page catalog.
 * @param revision - Source revision.
 * @param trackedFiles - Allowed link targets.
 * @param origin - Public site origin for distinguishing external links.
 */
export async function finishGuides(output, pages, revision, trackedFiles, origin)
{
	const highlighter = await createHighlighter({ themes: ['github-dark-default'], langs: languages });
	const results = {};
	try
	{
		for(const guide of docPages)
		{
			const path = join(output, guide.route, 'index.html');
			const html = await readFile(path, 'utf8');
			const article = html.match(/<article>([\s\S]*?)<\/article>/);
			assert(article, guide.source);
			const rendered = processArticle(article[1], guide, { revision, trackedFiles, origin }, highlighter);
			const { headings, links, body, outline } = rendered;
			const { sourceUrl, sourceSha256 } = pages[guide.route];
			const metadata = { ...guide, sourceUrl, sourceSha256, headings };
			results[guide.route] = { metadata, links };
			await writeFile(path, html.replace('<!--outline-->', () => outline)
				.replace(article[0], () => '<article>' + body + '</article>'));
		}
		validateDocumentationAnchors(results);
	} finally
	{
		highlighter.dispose();
	}
}

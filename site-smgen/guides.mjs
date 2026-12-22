/** @file Preserve public fragments and link provenance on Pandoc HTML. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseFragment, serialize } from 'parse5';
import { createHighlighter } from 'shiki';
import { docPages } from '../site/registry.mjs';
import { scenarios } from './l4yaml/scenarios.mjs';
import { opensNewTab } from '../site/link-target.mjs';
import { documentationImage, rewriteDocumentationLink, syntaxClasses, validateDocumentationAnchors } from '../scripts/generate-site-content.mjs';

const text = node => node.value ?? (node.childNodes ?? []).map(text).join('');

/**
 * Replace Shiki's inline colors with classes. An inline color would keep its dark value in the light
 * theme; a class takes its color from the stylesheet in both.
 *
 * @param node - Highlighted pre element.
 * @param source - Guide path, for the error when a color has no class.
 */
function themedCode(node, source)
{
	const style = node.attrs?.find(attribute => attribute.name === 'style');
	if(style)
	{
		const rest = [];
		for(const declaration of style.value.split(';').filter(Boolean))
		{
			const [name, value] = declaration.split(':').map(part => part.trim());
			// The stylesheet sets the block's own text and background colors.
			if(node.tagName === 'pre' && (name === 'color' || name === 'background-color')) continue;
			if(name !== 'color')
			{
				rest.push(declaration);
				continue;
			}
			const syntaxClass = syntaxClasses.get(value.toLowerCase());
			assert.ok(syntaxClass, `${source}: code color ${value} has no syntax class`);
			const existing = node.attrs.find(attribute => attribute.name === 'class');
			if(existing) existing.value += ' ' + syntaxClass;
			else node.attrs.push({ name: 'class', value: syntaxClass });
		}
		if(rest.length > 0) style.value = rest.join(';');
		else node.attrs = node.attrs.filter(attribute => attribute !== style);
	}
	for(const child of node.childNodes ?? []) themedCode(child, source);
	return node;
}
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
				href.value = page.id === 'benchmarks' && href.value === '../evidence/benchmark-runs.json'
					? '../../../benchmark-runs.json' : rewriteDocumentationLink(href.value, page, options);
				// Repository paths may have become GitHub links during rewriting.
				if(opensNewTab(href.value, options.origin) && !node.attrs.some(attr => attr.name === 'download'))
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
		if(node.tagName === 'img')
		{
			const { src, width, height } = documentationImage(node.attrs.find(a => a.name === 'src')?.value, page);
			const alt = node.attrs.find(a => a.name === 'alt')?.value;
			assert(alt?.trim(), 'Missing image description in ' + page.source);
			node.attrs = [{ name: 'src', value: src }, { name: 'alt', value: alt }
				, { name: 'width', value: String(width) }
				, { name: 'height', value: String(height) }
				, { name: 'loading', value: 'lazy' }, { name: 'decoding', value: 'async' }];
			const parent = node.parentNode;
			assert.notEqual(parent.tagName, 'a', 'Screenshots already link to the full image');
			const link = parseFragment('<a target="_blank" rel="noopener noreferrer"></a>').childNodes[0];
			link.attrs.push({ name: 'href', value: src }, { name: 'aria-label', value: 'Open full-size image: ' + alt });
			link.childNodes.push(node);
			link.parentNode = parent;
			parent.childNodes[parent.childNodes.indexOf(node)] = link;
			node.parentNode = link;
		}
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
			Object.assign(node, themedCode(parseFragment(html).childNodes[0], page.source));
			return;
		}
		for(const child of node.childNodes ?? []) visit(child);
	}
	visit(article);
	if(page.id === 'benchmarks')
	{
		const tables = article.childNodes.filter(node => node.tagName === 'table');
		assert.equal(tables.length, 6, 'Benchmark table order changed');
		for(const table of tables.slice(0, 2))
		{
			table.attrs.push({ name: 'class', value: 'run-comparison' });
			const rows = table.childNodes.find(node => node.tagName === 'tbody').childNodes;
			for(const row of rows.filter(node => node.tagName === 'tr'))
			{
				const [label, ...values] = row.childNodes.filter(node => node.tagName === 'td');
				label.nodeName = label.tagName = 'th';
				label.attrs.push({ name: 'scope', value: 'row' });
				assert.equal(values.length, 3);
				for(const cell of values)
				{
					const [, duration, cpu] = text(cell).match(/^(.+) \((.+)\)$/);
					cell.childNodes = parseFragment('<b>' + escape(duration) + '</b><small>' + escape(cpu) + '</small>').childNodes;
				}
			}
		}
		const controls = parseFragment(`<fieldset class="run-picker"><legend>Compare consumer runs</legend>
			<label><input type="radio" name="runs" value="one" checked> Most recent</label>
			<label><input type="radio" name="runs" value="two"> Last two</label>
			<label><input type="radio" name="runs" value="all"> All three</label>
		</fieldset>`);
		article.childNodes.splice(article.childNodes.indexOf(tables[0]), 0, ...controls.childNodes);
	}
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
			if(guide.id === 'verified-data')
			{
				const form = await readFile(new URL('./constraints/form.html', import.meta.url), 'utf8');
				rendered.body = rendered.body.replace('</p>', () => '</p>' + form);
			}
			if(guide.id === 'adoption')
			{
				const markup = await readFile(new URL('./l4yaml/lab.html', import.meta.url), 'utf8');
				const lab = markup.replace('<!--example-->', () => escape(scenarios[0].variants[0][1]));
				const start = rendered.body.indexOf('id="try-l4yaml"');
				const end = rendered.body.indexOf('</p>', start);
				assert(start >= 0 && end > start, 'Missing L4YAML introduction');
				rendered.body = rendered.body.slice(0, end + 4) + lab + rendered.body.slice(end + 4);
			}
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

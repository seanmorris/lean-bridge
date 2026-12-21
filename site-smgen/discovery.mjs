/** @file Build SMGen discovery metadata from the public registry and Git. */
import descriptions from './descriptions.json' with { type: 'json' };

const sections = {
	Start: 'start', 'Build and publish': 'build', 'Use a package': 'use'
	, 'Verified data types': 'verified-data'
	, Concepts: 'concepts', Reference: 'reference', Contributing: 'contributing'
};
const parents = {
	lean: 'Build and publish', consume: 'Use a package', publish: 'Publish'
	, contributing: 'Contributing', concepts: 'Concepts'
};

/**
 * Read only guide history. A shallow boundary is not an edit to every file.
 *
 * @param git - Checkout command runner.
 * @param guides - Documentation registry.
 */
export function guideDates(git, guides)
{
	const sources = guides.filter(p => !p.legacy).map(p => p.source);
	const log = git('log', '--no-show-signature', '--no-renames', '--format=@%cI %P', '--name-only', '--', ...sources);
	const shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
	const dates = new Map();
	let date;
	for(const line of log.split('\n'))
	{
		if(line.startsWith('@'))
		{
			const [stamp, parent] = line.slice(1).split(' ');
			date = parent || !shallow ? stamp : undefined;
		}
		else if(date && line && !dates.has(line)) dates.set(line, date);
	}
	return dates;
}

/**
 * Select real parent pages only. Some groups, such as Reference, have no landing page.
 *
 * @param route - Public route.
 * @param page - Registry entry.
 */
function ancestors(route, page)
{
	if(route === '/') return [];
	const result = [{ title: 'Home', path: '/' }];
	if(page.kind === 'demo') result.push({ title: 'Demos', path: '/demos/' });
	if(page.kind === 'guide' && route !== '/docs/')
	{
		result.push({ title: 'Docs', path: '/docs/' });
		const folder = route.split('/')[2];
		const path = '/docs/' + folder + '/';
		if(parents[folder] && path !== route) result.push({ title: parents[folder], path });
	}
	return result;
}

/**
 * Supply the same URL, description and hierarchy to the page and its indexes.
 *
 * @param route - Public route.
 * @param page - Catalog entry.
 * @param options - Site URL, registry order and source history.
 * @param options.baseUrl - Public base URL without a trailing slash.
 * @param options.weight - Registry order within each index section.
 * @param options.dates - Committed source dates by path.
 */
export function discovery(route, page, { baseUrl, weight, dates })
{
	const fields = { title: page.title, route, toc: false, indexable: !page.legacy && page.kind !== 'missing' };
	fields.noSearch = page.kind !== 'guide' || !fields.indexable;
	// This controls the citation corpus, not the site-wide launcher.
	fields.assistant = !fields.noSearch;
	if(page.kind === 'missing') return fields;
	const breadcrumbs = ancestors(route, page);
	fields.breadcrumbs = breadcrumbs;
	if(page.legacy) return fields;

	const description = page.summary ?? descriptions[page.id];
	if(!description) throw new Error('Missing page description: ' + route);
	const section = page.kind === 'guide' ? sections[page.group] : route === '/' ? 'start' : 'demos';
	const url = baseUrl + route;
	const modified = dates.get(page.source);
	const type = { home: 'WebSite', gallery: 'CollectionPage', demo: 'WebPage', guide: 'WebPage' };
	const jsonld = {
		'@context': 'https://schema.org', '@type': type[page.kind]
		, name: page.title, url, description, inLanguage: 'en'
		, image: baseUrl + '/assets/' + page.card, dateModified: modified
	};
	if(page.kind === 'guide' || page.kind === 'demo')
	{
		jsonld.mainEntity = {
			'@type': page.kind === 'guide' ? 'TechArticle' : 'WebApplication'
			, name: page.title, description, url
		};
	}
	if(breadcrumbs.length)
	{
		jsonld.breadcrumb = {
			'@type': 'BreadcrumbList'
			, itemListElement: [...breadcrumbs, { title: page.title, path: route }].map(({ title, path }, i) => ({
				'@type': 'ListItem', position: i + 1, name: title, item: baseUrl + path
			}))
		};
	}
	if(modified) Object.assign(fields, { modified, date: modified, feeds: ['docs'] });
	return { ...fields, 'description-meta': description, llms: { section, weight }, jsonld };
}

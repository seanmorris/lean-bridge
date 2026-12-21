/**
 * Build the preview or Pages artifact from allowlisted guides and demos.
 *
 * @file
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { docPages, demos, demoGroups } from '../site/registry.mjs';
import { featuredDemos } from '../site/demo-presentation.mjs';
import { normalizeBase } from '../site/paths.mjs';
import { readBuildContext } from '../site/build-context.mjs';
import { themeScript } from '../site/theme.mjs';
import { publishStagedSite } from '../scripts/build-demos-site.mjs';
import { finishGuides } from './guides.mjs';
import { fullGuide } from './llms.mjs';
import { assemble } from './inventory.mjs';
import { discovery, guideDates } from './discovery.mjs';
import { renderCard } from './browser.mjs';

const project = import.meta.dirname;
const root = dirname(project);
const base = normalizeBase(process.env.LEAN_BRIDGE_SITE_BASE);
const baseUrl = 'https://seanmorris.github.io' + base.slice(0, -1);
const context = readBuildContext(root);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 ** 2 });
context.modified ||= Boolean(git('ls-files', '--others', '--exclude-standard', '--', 'site-smgen'));
const tracked = new Set(git('ls-files', '-z').split('\0'));
// An unpushed HEAD is not a valid GitHub link. Only an explicit preview may
// point at the upstream tree, and that output must not be packaged for Pages.
const linkCommit = process.argv.includes('--preview-links')
	? git('rev-parse', '--verify', '@{upstream}^{commit}').trim() : context.commit;
const previewLinks = linkCommit !== context.commit;
const revision = context.commit.slice(0, 7) + (context.modified ? ' + local changes' : '')
	+ (previewLinks ? ' · GitHub links: ' + linkCommit.slice(0, 7) : '');
const linkFiles = previewLinks ? new Set(tracked) : tracked;
if(previewLinks)
{
	context.modified = true;
	// A rename is a new path on GitHub, even when the contents are identical.
	for(const path of git('diff', '--cached', '--no-renames', '--diff-filter=A', '--name-only', '-z', linkCommit).split('\0'))
		linkFiles.delete(path);
	console.log('Preview GitHub links use upstream ' + linkCommit);
}
const destination = process.argv.includes('--pages') ? join(root, 'build/github-pages') : join(project, 'dist');
await mkdir(dirname(destination), { recursive: true });
const scratch = await mkdtemp(join(dirname(destination), '.work-'));
const assets = join(scratch, 'static/assets');
const output = join(scratch, 'rendered');
const pages = {
	'/': { kind: 'home', title: 'Lean libraries as packages for other languages'
		, summary: 'Write and prove a library in Lean. Lean Bridge builds it into packages that other languages install and call like any other library.' }
	, '/demos/': { kind: 'gallery', title: 'Demos'
		, summary: 'Run algorithms compiled from Lean, change their inputs, inspect their proofs, and compare browser benchmarks.' }
	, '/404/': { kind: 'missing', title: 'Page not found' }
};
const navigation = {};

/** Stage canonical inputs and navigation without copying unregistered files. */
async function preparePages()
{
	for(const demo of demos) pages[demo.canonicalPage] = { ...demo, title: demo.algorithm, kind: 'demo' };
	for(const guide of docPages)
	{
		const { route, group, title, section, legacy, source } = guide;
		const neighbors = {};
		if(!legacy)
		{
			const sections = navigation[group] ??= {};
			const links = sections[section ?? ''] ??= {};
			links[route] = guide.navTitle ?? title;
			const sequence = docPages.filter(item => item.group === group && !item.legacy);
			const i = sequence.indexOf(guide);
			neighbors.prev = sequence[i - 1]?.route;
			neighbors.next = sequence[i + 1]?.route;
		}
		if(!tracked.has(source)) throw new Error('Untracked guide: ' + source);
		if(!linkFiles.has(source)) throw new Error('Guide not available upstream: ' + source);
		pages[route] = { ...guide, kind: 'guide', neighbors
			, sourceUrl: 'https://github.com/seanmorris/lean-bridge/blob/' + linkCommit + '/' + source };
	}
	const dates = guideDates(git, docPages);
	const manual = ['# Lean Bridge documentation', '[Guide index](' + baseUrl + '/llms.txt)'];
	let weight = 0;
	for(const [route, page] of Object.entries(pages))
	{
		const dir = join(scratch, 'pages', route);
		await mkdir(dir, { recursive: true });
		const body = page.source ? await readFile(join(root, page.source), 'utf8') : '';
		if(page.source) page.sourceSha256 = createHash('sha256').update(body).digest('hex');
		if(page.kind === 'guide' && !page.legacy)
			manual.push(fullGuide(body, page, { baseUrl, revision: linkCommit, trackedFiles: linkFiles }));
		const fields = discovery(route, page, { baseUrl, weight: weight++, dates });
		const metadata = Object.entries(fields).map(([key, value]) => key + ': ' + JSON.stringify(value));
		await writeFile(join(dir, 'index.md'), ['---', ...metadata, '---', '', body].join('\n'));
	}
	await mkdir(join(scratch, 'static'), { recursive: true });
	await writeFile(join(scratch, 'static/llms-full.txt'), manual.join('\n\n'));
}

/**
 * Read the gallery's worked example from the backoff demo's own sources, so
 * the page cannot show a signature, command, or call that no longer exists.
 */
async function galleryPath()
{
	const slug = 'lean-backoff';
	const read = file => readFile(join(root, 'demos', slug, file), 'utf8');
	const [lean, example] = await Promise.all([read('Backoff.lean'), read('example.mjs')]);
	const path = {
		signature: lean.match(/^def delay .*(?= := do$)/mu)?.[0]
		, imported: example.match(/^import .*$/mu)?.[0]
		, call: example.match(/^console\.log\((api\.delay\(.*\))\);$/mu)?.[1]
		, command: 'lean-bridge build --project demos/' + slug + ' --target npm --output release'
		, page: demos.find(demo => demo.slug === slug).canonicalPage
	};
	if(Object.values(path).some(value => !value)) throw new Error('The gallery example no longer matches ' + slug);
	return path;
}

/** Produce isolated client chunks and server rendering for the demo routes. */
async function workbenches()
{
	const config = { root: project, configFile: false, publicDir: false, base, logLevel: 'warn' };
	const input = join(project, 'hydrate.mjs');
	const clientRoot = join(scratch, 'client');
	await build({ ...config, build: {
		outDir: clientRoot, emptyOutDir: false
		, manifest: true, rollupOptions: { input }
	} });
	await cp(join(clientRoot, 'assets'), assets, { recursive: true });
	const manifest = JSON.parse(await readFile(join(clientRoot, '.vite/manifest.json')));
	const client = manifest['hydrate.mjs'].file;
	// Include the workbench styles on first paint, even without JavaScript.
	for(const demo of demos)
	{
		const route = demo.slug === 'lean-sweep-and-prune' ? 'sweep' : demo.slug.slice(5);
		const styles = new Set();
		/**
		 * Visit dependencies before including the page styles.
		 *
		 * @param key - Vite manifest entry.
		 */
		function include(key)
		{
			const chunk = manifest[key];
			for(const dependency of chunk.imports ?? []) include(dependency);
			for(const file of chunk.css ?? []) styles.add(file);
		}
		include('../site/app/routes/' + route + '.tsx');
		pages[demo.canonicalPage].styles = [...styles];
	}
	const server = join(scratch, 'server');
	await build({ ...config, build: { ssr: join(project, 'render.mjs'), outDir: server, emptyOutDir: false } });
	const { render } = await import(join(server, 'render.js'));
	return { client, render };
}

try
{
	await preparePages();
	const { client, render } = await workbenches();
	const catalog = join(scratch, 'catalog.json');
	await writeFile(catalog, JSON.stringify({
		base, revision, pages, navigation, client, demos, themeScript
		, groups: demoGroups, featured: featuredDemos, path: await galleryPath()
	}));
	// Every gallery card shows its demo; a demo without a captured thumbnail cannot be published.
	for(const { slug } of demos)
		await cp(join(project, 'thumbnails', slug + '.jpg'), join(assets, 'thumbnails', slug + '.jpg'));
	await cp(join(project, 'navigation.mjs'), join(assets, 'navigation.mjs'));
	await cp(join(project, 'gallery-filter.mjs'), join(assets, 'gallery-filter.mjs'));
	await cp(join(project, 'links.mjs'), join(assets, 'links.mjs'));
	// The home hero's bridge: its script, the model, and the two pictures shown where WebGL is missing.
	await cp(join(project, 'hero.mjs'), join(assets, 'hero.mjs'));
	await cp(join(project, 'hero-model.mjs'), join(assets, 'hero-model.mjs'));
	await cp(join(project, 'hero'), join(assets, 'hero'), { recursive: true });
	const guides = docPages.filter(page => !page.legacy).map(({ title, route, group, searchAliases }) =>
		({ title, route, group, searchAliases }));
	await build({
		root: project, configFile: false, publicDir: false, logLevel: 'warn'
		, define: { 'import.meta.guides': JSON.stringify(guides) }
		, build: {
			outDir: assets, emptyOutDir: false
			, lib: { entry: join(project, 'search.mjs'), formats: ['es'], fileName: () => 'search.mjs' }
		}
	});
	await cp(join(project, 'node_modules/smgen-search/LICENSE'), join(assets, 'smgen-search-LICENSE.txt'));
	const shared = await readFile(join(root, 'demos/shared/site.css'), 'utf8');
	const styles = await readFile(join(root, 'site/app/styles.css'), 'utf8');
	const crumbs = await readFile(join(project, 'breadcrumbs.css'), 'utf8');
	const css = styles.replace(/^@import .*;$/m, () => shared) + '\n' + crumbs;
	await writeFile(join(assets, 'site.css'), css);
	await renderCard(join(assets, 'social.png'), css);
	execFileSync('php', ['node_modules/smgen/bin/smgen.php', 'build'], {
		cwd: project, stdio: ['ignore', 'pipe', 'inherit']
		, env: { ...process.env, BRIDGE_CATALOG: catalog
			, BASE_URL: baseUrl
			, SMG_SEARCH: join(project, 'node_modules/.bin/smgen-search')
			, MIN_NGRAMS: '1', MAX_NGRAMS: '1', BLOOM_ERROR_RATE: '0.0001'
			, MIN_PREFIX: '3', MAX_PREFIX: '16'
			, PAGES_DIR: join(scratch, 'pages'), STATIC_DIR: join(scratch, 'static')
			, OUTPUT_DIR: output, BUILD_JOBS: '2' }
	});
	await finishGuides(output, pages, linkCommit, linkFiles, new URL(baseUrl).origin);
	// Read final heading IDs so citations follow the same bookmarks as guide links.
	execFileSync(process.execPath, [
		'node_modules/smgen-assistant/bin/smgen-assistant.mjs', 'build'
		, '--pages', join(scratch, 'pages'), '--output', output
		, '--config', '.smgen-assistant.yaml', '--base-url', base
	], { cwd: project, stdio: 'inherit' });
	for(const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md'])
		await cp(join(project, 'node_modules/smgen-assistant', file), join(output, '__smgen-assistant', file));
	await assemble({ output, root, base, context, tracked, render });
	const staging = scratch + '-ready';
	await rename(output, staging);
	await publishStagedSite(staging, destination);
	console.log('Built', Object.keys(pages).length, 'routes in', destination, 'for', base);
} finally
{
	await rm(scratch, { recursive: true, force: true });
}

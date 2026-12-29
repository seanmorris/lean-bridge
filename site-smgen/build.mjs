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
import { docPages, demos, demoGroups, documentationImages } from '../site/registry.mjs';
import { featuredDemos } from '../site/demo-presentation.mjs';
import { normalizeBase } from '../site/paths.mjs';
import { siteOrigin } from '../site/deployment.mjs';
import { readBuildContext } from '../site/build-context.mjs';
import { themeScript } from '../site/theme.mjs';
import { analyticsScript } from '../site/analytics.mjs';
import { benchmarkGuide } from '../site/benchmark-results.mjs';
import { publishStagedSite } from '../scripts/build-demos-site.mjs';
import { finishGuides } from './guides.mjs';
import { fullGuide } from './llms.mjs';
import { assemble } from './inventory.mjs';
import { discovery, guideDates } from './discovery.mjs';
import { renderCards } from './browser.mjs';
import notes from './algorithm-notes.json' with { type: 'json' };

const project = import.meta.dirname;
const root = dirname(project);
const base = normalizeBase(process.env.LEAN_BRIDGE_SITE_BASE);
const baseUrl = siteOrigin + base.slice(0, -1);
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

/** Check the guide's Lean source and the lazy browser package against the same receipt. */
async function copyPlayground()
{
	const source = join(project, 'constraints');
	const bundle = join(source, 'bundle');
	const dest = join(assets, 'constraints');
	const info = 'lean-constraints/runtime/package-info.json';
	const { name, digests } = JSON.parse(await readFile(join(bundle, info)));
	if(name !== '@lean-bridge/constraints') throw Error('Unexpected constraint playground package: ' + name);
	const files = ['Constraints.lean', 'lean-toolchain', 'lakefile.toml', 'lean-bridge.exports.json']
		.map(file => 'lean-constraints/' + file);
	for(const ext of ['mjs', 'wasm'])
	{
		files.push('lean-constraints/runtime/lean-constraints.' + ext);
		const shared = Object.keys(digests).filter(key => /^shared\/gallery-[\w-]+\.(wasm|mjs)$/.test(key) && key.endsWith('.' + ext));
		if(shared.length !== 1) throw Error('Missing or ambiguous guide runtime: ' + ext);
		files.push(shared[0]);
	}
	for(const key of files)
	{
		const file = key.startsWith('lean-constraints/runtime/') || key.startsWith('shared/')
			? join(bundle, key) : join(source, key.split('/')[1]);
		if(createHash('sha256').update(await readFile(file)).digest('hex') !== digests[key])
			throw Error('Constraint playground package is out of date: ' + key);
		await cp(file, join(dest, key));
	}
	await cp(join(bundle, info), join(dest, info));
	for(const file of ['playground.css', 'playground.mjs', 'mount.mjs']) await cp(join(source, file), join(dest, file));
}
/**
 * Check the installed package and reuse the guide's shared runtime.
 *
 * @param views Select the optional owned companion.
 */
async function copyYamlDemo(views)
{
	const bundle = join(project, 'constraints/bundle');
	const slug = views ? 'lean-yaml-views' : 'lean-yaml';
	const target = views ? 'lean-yaml/views' : 'lean-yaml/runtime';
	const info = await readFile(join(bundle, target, 'package-info.json'));
	const { digests, name } = JSON.parse(info);
	if(name !== (views ? '@lean-bridge/yaml-views' : '@lean-bridge/yaml')) throw Error('Unexpected YAML demo package');
	const check = async (file, digest) => {
		if(createHash('sha256').update(await readFile(file)).digest('hex') !== digest)
			throw Error('YAML demo package is out of date: ' + file);
	};
	await mkdir(join(assets, 'constraints', target), { recursive: true });
	const notice = join(bundle, target, 'LICENSE.txt');
	await check(notice, digests[slug + '/LICENSE']);
	if(views)
	{
		await check(join(root, 'demos/shared/view-scope.mjs'), digests[slug + '/view-scope.mjs']);
		await check(join(root, 'demos/lean-yaml/Yaml.lean'), digests[slug + '/Yaml.lean']);
		for(const file of ['YamlViews.lean', 'api.mjs', 'read-cache.mjs', 'lean-bridge.exports.json'])
			await check(join(root, 'demos/lean-yaml/views', file), digests[slug + '/' + file]);
	}
	await cp(notice, join(assets, 'constraints', target, 'LICENSE.txt'));
	for(const ext of ['mjs', 'wasm'])
	{
		const file = target + '/' + slug + '.' + ext;
		await check(join(bundle, file), digests[file]);
		await cp(join(bundle, file), join(assets, 'constraints', file));
		const shared = Object.keys(digests).filter(key => /^shared\/gallery-[\w-]+\.(wasm|mjs)$/.test(key) && key.endsWith('.' + ext));
		if(shared.length !== 1) throw Error('Missing or ambiguous YAML demo runtime: ' + ext);
		await check(join(assets, 'constraints', shared[0]), digests[shared[0]]);
	}
	await writeFile(join(assets, 'constraints', target, 'package-info.json'), info);
}

/** Publish the independent parser with its license and the existing guide runtime. */
async function copyYamlLab()
{
	const source = join(project, 'l4yaml');
	const bundle = join(project, 'constraints/bundle');
	const target = 'lean-yaml-pilot/runtime';
	const info = await readFile(join(bundle, target, 'package-info.json'));
	const { digests, name } = JSON.parse(info);
	if(name !== '@lean-bridge/l4yaml') throw Error('Unexpected L4YAML package');
	const dest = join(assets, 'l4yaml');
	await mkdir(dest);
	const check = async (file, digest) => {
		if(createHash('sha256').update(await readFile(file)).digest('hex') !== digest)
			throw Error('L4YAML package is out of date: ' + file);
	};
	await check(join(root, 'lean-toolchain'), digests['lean-yaml-pilot/lean-toolchain']);
	await check(join(root, 'integrations/l4yaml/Pilot.lean'), digests['lean-yaml-pilot/Pilot.lean']);
	const wrapper = join(bundle, target, 'Pilot.lean');
	await check(wrapper, digests['lean-yaml-pilot/Pilot.lean']);
	await cp(wrapper, join(dest, 'Pilot.lean'));
	const notice = join(bundle, target, 'LICENSE.txt');
	await check(notice, '31927613c68fb756ca9751c763b3f307067e49115b6a92128b59f50021c5ae58');
	await check(notice, digests['lean-yaml-pilot/LICENSE']);
	await cp(notice, join(dest, 'LICENSE.txt'));
	for(const file of ['lab.css', 'lab.mjs', 'scenarios.mjs'])
		await cp(join(source, file), join(dest, file));
	for(const ext of ['mjs', 'wasm'])
	{
		const file = target + '/lean-yaml-pilot.' + ext;
		await check(join(bundle, file), digests[file]);
		await cp(join(bundle, file), join(assets, 'constraints', file));
		const shared = Object.keys(digests).filter(key => /^shared\/gallery-[\w-]+\.(wasm|mjs)$/.test(key) && key.endsWith('.' + ext));
		if(shared.length !== 1) throw Error('Missing or ambiguous L4YAML runtime: ' + ext);
		await check(join(assets, 'constraints', shared[0]), digests[shared[0]]);
	}
	await writeFile(join(assets, 'constraints', target, 'package-info.json'), info);
}

const output = join(scratch, 'rendered');
const pages = {
	'/': { kind: 'home', title: 'Package Lean 4 libraries for other languages'
		, summary: 'Lean Bridge builds a Lean 4 library and its proofs into Python wheels, npm packages, Rust crates, and packages for C, C++, .NET, the JVM, Ruby, Perl, PHP, and WASI.' }
	, '/demos/': { kind: 'gallery', title: 'Demos'
		, searchTitle: 'Interactive algorithms with Lean proofs'
		, summary: 'Run algorithms compiled from Lean, change their inputs, inspect their proofs, and compare browser benchmarks.' }
	, '/404/': { kind: 'missing', title: 'Page not found' }
};
const navigation = {};

/** Stage canonical inputs and navigation without copying unregistered files. */
async function preparePages()
{
	await mkdir(join(scratch, 'static'), { recursive: true });
	for(const demo of demos)
	{
		const { slug, algorithm: title, canonicalPage } = demo;
		const note = notes[slug];
		if(!note) throw new Error('Missing algorithm notes for ' + slug);
		const related = demos.find(other => other.slug === note.related);
		if(!related || related.slug === slug) throw new Error('Invalid related demo for ' + slug);
		pages[canonicalPage] = {
			...demo, title, kind: 'demo', note, related
			, searchTitle: title + ' demo with Lean proofs'
		};
	}
	for(const guide of docPages)
	{
		const { route, group, title, section, legacy, source } = guide;
		const neighbors = {};
		if(!legacy && !guide.demoGuide)
		{
			const sections = navigation[group] ??= {};
			const links = sections[section ?? ''] ??= {};
			links[route] = guide.navTitle ?? title;
			const sequence = docPages.filter(item => item.group === group && !item.legacy && !item.demoGuide);
			const i = sequence.indexOf(guide);
			neighbors.prev = sequence[i - 1]?.route;
			neighbors.next = sequence[i + 1]?.route;
		}
		if(!tracked.has(source)) throw new Error('Untracked guide: ' + source);
		if(!linkFiles.has(source)) throw new Error('Guide not available upstream: ' + source);
		pages[route] = { ...guide, kind: 'guide', neighbors
			, searchTitle: guide.id === 'wit-wasi' ? 'Run Lean 4 components with WIT and WASI'
				: guide.id === 'php' ? 'Call Lean 4 from PHP and PHP-Wasm'
					: guide.consumerIds ? 'Call Lean 4 from ' + title : title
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
		if(page.id === 'benchmarks')
		{
			const snapshot = await readFile(join(root, 'docs/evidence/benchmark-runs.json'));
			if(body !== benchmarkGuide(JSON.parse(snapshot))) throw Error('Benchmark guide differs from the recorded measurements');
			await writeFile(join(scratch, 'static/benchmark-runs.json'), snapshot);
		}
		if(page.source) page.sourceSha256 = createHash('sha256').update(body).digest('hex');
		if(page.kind === 'guide' && !page.legacy)
			manual.push(fullGuide(body, page, { baseUrl, revision: linkCommit, trackedFiles: linkFiles }));
		if(!page.legacy && page.kind !== 'missing')
			page.card = route === '/' ? 'social.png' : 'social/' + route.slice(1, -1) + '.png';
		const fields = discovery(route, page, { baseUrl, weight: weight++, dates });
		const metadata = Object.entries(fields).map(([key, value]) => key + ': ' + JSON.stringify(value));
		await writeFile(join(dir, 'index.md'), ['---', ...metadata, '---', '', body].join('\n'));
	}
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

/**
 * The home page shows the backoff demo's `ceiling` and its theorem `bounded`. The build fails if the
 * demo's Lean sources no longer contain them, so the page cannot show a theorem the demo does not prove.
 */
async function provedExample()
{
	const read = file => readFile(join(root, 'demos/lean-backoff', file), 'utf8');
	const flat = text => text.replace(/\s+/gu, ' ');
	const [definition, proof] = (await Promise.all([read('Backoff.lean'), read('Proof.lean')])).map(flat);
	if(!definition.includes('def ceiling (base cap : Nat) (attempt : Nat) := min cap (base * 2 ^ attempt)')
		|| !proof.includes('theorem bounded (b c i : Nat) : ceiling b c i ≤ c := Nat.min_le_left _ _'))
		throw new Error('The home page theorem no longer matches the backoff demo');
}

/**
 * The hashes recorded for the backoff demo's package, for the home page. They are read from the
 * package record at build time, so the page cannot show a hash the site does not check.
 */
async function packageRecord()
{
	const slug = 'lean-backoff';
	const { digests, receipt } = JSON.parse(await readFile(join(root, 'demos', slug, 'runtime/package-info.json'), 'utf8'));
	const rows = [
		['Backoff.lean', digests[slug + '/Backoff.lean']]
		, ['lean-toolchain', digests[slug + '/lean-toolchain']]
		, [slug + '.mjs', digests[slug + '/runtime/' + slug + '.mjs']]
		, [slug + '.wasm', digests[slug + '/runtime/' + slug + '.wasm']]
		, ['package receipt', receipt]
	];
	if(rows.some(([, hash]) => !/^[0-9a-f]{64}$/u.test(hash ?? ''))) throw new Error('The package record no longer matches ' + slug);
	return { rows, page: demos.find(demo => demo.slug === slug).canonicalPage };
}

/** Produce isolated client chunks and server rendering for the demo routes. */
async function workbenches()
{
	const config = { root: project, configFile: false, publicDir: false, base, logLevel: 'warn' };
	const input = [join(project, 'hydrate.mjs'), join(project, 'controller.mjs')];
	const clientRoot = join(scratch, 'client');
	await build({ ...config, build: {
		outDir: clientRoot, emptyOutDir: false
		, manifest: true, rollupOptions: { input }
	} });
	await cp(join(clientRoot, 'assets'), assets, { recursive: true });
	const manifest = JSON.parse(await readFile(join(clientRoot, '.vite/manifest.json')));
	const controllers = new Set();
	/**
	 * Visit static imports in dependency order. Vite doesn't emit preload
	 * links for JS entry points without HTML; don't include lazy imports.
	 *
	 * @param entry - Vite manifest key.
	 */
	function dependencies(entry)
	{
		const seen = new Set();
		const result = [];
		/**
		 * Emit each dependency only once, before its importer.
		 *
		 * @param key - Vite manifest key.
		 */
		function visit(key)
		{
			if(seen.has(key)) return;
			seen.add(key);
			for(const child of manifest[key].imports ?? []) visit(child);
			result.push(manifest[key]);
		}
		for(const key of manifest[entry].imports ?? []) visit(key);
		return result;
	}
	for(const demo of demos)
	{
		const page = pages[demo.canonicalPage];
		const route = demo.slug === 'lean-sweep-and-prune' ? 'sweep' : demo.slug.slice(5);
		const key = '../site/app/routes/' + route + '.tsx';
		// Include all route styles on first paint, even without JavaScript.
		const chunks = [...dependencies(key), manifest[key]];
		page.styles = [...new Set(chunks.flatMap(chunk => chunk.css ?? []))];
		// Package adapters with a workbench module own their controls directly.
		const standalone = demo.packageAdapter && tracked.has('demos/' + demo.slug + '/workbench.mjs');
		if(standalone) controllers.add(demo.slug);
		const entry = standalone ? 'controller.mjs' : 'hydrate.mjs';
		page.client = manifest[entry].file;
		page.imports = dependencies(entry).map(chunk => chunk.file);
		// Backoff and YAML load in a worker, which has a separate preload cache.
		if(demo.slug !== 'lean-backoff' && demo.slug !== 'lean-yaml')
		{
			const { digests } = JSON.parse(await readFile(join(root, 'demos', demo.slug, 'runtime/package-info.json')));
			const shared = Object.keys(digests).find(path => /^shared\/gallery-[\w-]+\.wasm$/u.test(path));
			const component = demo.slug + '/runtime/' + demo.slug + '.wasm';
			if(!shared || !digests[component]) throw Error('Missing Wasm assets for ' + demo.slug);
			pages[demo.canonicalPage].wasm = [shared, component].map(path => demo.runtimeBase + path);
		}
	}
	const server = join(scratch, 'server');
	await build({ ...config, build: { ssr: join(project, 'render.mjs'), outDir: server, emptyOutDir: false } });
	const { render } = await import(join(server, 'render.js'));
	return async (slug, sources) => {
		const standaloneProof = controllers.has(slug);
		const markup = await render(slug, { ...sources, standaloneProof });
		if(markup.includes('data-controller-base=') !== standaloneProof || markup.includes('data-proof-config=') !== standaloneProof)
			throw new Error('Workbench and client disagree for ' + slug);
		return markup;
	};
}

try
{
	await preparePages();
	const render = await workbenches();
	const catalog = join(scratch, 'catalog.json');
	await writeFile(catalog, JSON.stringify({
		base, revision, pages, navigation, demos, themeScript, analyticsScript
		, groups: demoGroups, featured: featuredDemos, path: await galleryPath()
		, record: await packageRecord()
	}));
	await provedExample();
	for(const [source, image] of Object.entries(documentationImages))
	{
		const bytes = await readFile(join(root, source));
		if(bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a'
			|| bytes.readUInt32BE(16) !== image.width || bytes.readUInt32BE(20) !== image.height)
			throw new Error('Check the reviewed PNG dimensions for ' + source);
		await writeFile(join(scratch, 'static', image.file), bytes);
	}
	// Every gallery card shows its demo; a demo without a captured thumbnail cannot be published.
	for(const { slug } of demos)
		await cp(join(project, 'thumbnails', slug + '.jpg'), join(assets, 'thumbnails', slug + '.jpg'));
	await cp(join(project, 'navigation.mjs'), join(assets, 'navigation.mjs'));
	await cp(join(project, 'gallery-filter.mjs'), join(assets, 'gallery-filter.mjs'));
	await build({
		configFile: false, publicDir: false
		, build: {
			outDir: assets, emptyOutDir: false, modulePreload: false
			, rollupOptions: {
				input: join(project, 'links.mjs')
				, output: { entryFileNames: 'links.mjs' }
			}
		}
	});
	for(const file of ['dijkstra-tooltip.png', 'dijkstra-tooltip-light.png'])
		await cp(join(project, file), join(assets, file));
	await copyPlayground();
	await copyYamlLab();
	await copyYamlDemo(false);
	await copyYamlDemo(true);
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
	await renderCards(assets, pages);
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

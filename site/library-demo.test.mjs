/** @file A library demo's folder, package record, and page agree with the manifest and the pinned upstream commit. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import manifest from '../demos/manifest.json' with { type: 'json' };
import { demos } from './registry.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const slug = 'lean-yaml';
const record = JSON.parse(await read('demos/' + slug + '/runtime/package-info.json'));
const route = await read('site/app/routes/yaml.tsx').then(String);

test('library entries reach the site registry with their upstream details', () => {
	assert.deepEqual(manifest.libraries.map(entry => entry.slug), [slug]);
	// The gallery's package build, proof checker, and reference catalog read `demos` only.
	assert.ok(manifest.demos.every(entry => entry.slug !== slug && !entry.library));
	for(const entry of manifest.libraries)
	{
		const demo = demos.find(item => item.slug === entry.slug);
		assert.deepEqual(demo.library, entry.library);
		assert.match(demo.library.commit, /^[0-9a-f]{40}$/u);
		assert.equal(new URL(demo.library.repository).origin, 'https://github.com');
		assert.equal(demo.runtimeKind, 'package');
		assert.equal(demo.runtimeBase, entry.runtimeBase);
	}
	for(const demo of demos.filter(item => !item.library)) assert.equal(demo.runtimeBase, '', demo.slug);
});

test('the demo folder holds the wrapper sources that its package record names', async () => {
	assert.equal(record.name, '@lean-bridge/yaml');
	for(const file of ['Yaml.lean', 'lakefile.toml', 'lean-toolchain', 'lean-bridge.exports.json'])
		assert.equal(sha256(await read('demos/' + slug + '/' + file)), record.digests[slug + '/' + file], file);
	const exports = JSON.parse(await read('demos/' + slug + '/lean-bridge.exports.json'));
	assert.deepEqual(exports.modules, [manifest.libraries[0].module]);
	assert.deepEqual(exports.exports, ['Yaml.normalize', 'Yaml.canonical', 'Yaml.parse']);
	assert.equal(exports.targets.npm.name, record.name);
	// Both browser packages must use the same dumper and anchor lookup implementation.
	const pilot = JSON.parse(await read('site-smgen/constraints/bundle/lean-yaml-pilot/runtime/package-info.json'));
	for(const name of ['Output/Dump', 'Parser/AnchorIndex'])
	{
		const path = '/L4YAML/' + name + '.lean';
		assert.match(record.digests[slug + path], /^[0-9a-f]{64}$/u);
		assert.equal(record.digests[slug + path], pilot.digests['lean-yaml-pilot' + path]);
	}
	for(const [path, file] of [['demos/' + slug, '../../integrations/l4yaml/'], ['integrations/l4yaml', './']])
		assert.ok(String(await read(path + '/stage.mjs')).includes('from "' + file + 'stage-source.mjs"'));
});

test('the demo loads its own bundle on the shared runtime the adoption guide publishes', async () => {
	const { runtimeBase } = manifest.libraries[0];
	assert.equal(runtimeBase, 'assets/constraints/');
	const bundle = 'site-smgen/constraints/bundle/' + slug + '/runtime/';
	assert.deepEqual(record, JSON.parse(await read(bundle + 'package-info.json')));
	for(const file of [slug + '.mjs', slug + '.wasm'])
		assert.equal(sha256(await read(bundle + file)), record.digests[slug + '/runtime/' + file], file);
	const shared = Object.keys(record.digests).filter(path => path.startsWith('shared/'));
	assert.equal(shared.length, 2);
	for(const file of shared)
		assert.equal(sha256(await read('site-smgen/constraints/bundle/' + file)), record.digests[file], file);
	const loader = String(await read('demos/' + slug + '/runtime.mjs'));
	assert.ok(loader.includes('"../' + runtimeBase + slug + '/runtime/' + slug + '.mjs"'));
	assert.ok(loader.includes('"../../' + bundle + slug + '.mjs"'));
});

/**
 * Check that a guide bundle directory holds one shared runtime and that every bundle in it loads that one.
 *
 * @param base - Directory URL that holds `shared/` and one folder for each bundle.
 */
const checkGuideBundles = async base => {
	const list = path => readdir(new URL(path, base)).then(names => names.sort());
	const file = path => readFile(new URL(path, base));
	const shared = await list('shared/');
	// A runtime file left behind by an earlier build keeps serving whichever bundle still names it,
	// and that bundle's own record still matches. Allow one Wasm runtime and its one loader.
	const [loader] = shared.filter(name => /^gallery-[\w-]{8}\.mjs$/u.test(name));
	const [wasm] = shared.filter(name => /^gallery-[\w-]{8}\.wasm$/u.test(name));
	assert.deepEqual(shared, [wasm, loader].sort());
	assert.equal(String(await file('shared/' + loader)).match(/gallery-[\w-]+\.wasm/gu).every(name => name === wasm), true);
	const bundles = (await list('./')).filter(name => name !== 'shared');
	for(const bundle of bundles)
	{
		const { digests } = JSON.parse(await file(bundle + '/runtime/package-info.json'));
		const served = Object.keys(digests).filter(path => path.startsWith('shared/') || path.startsWith(bundle + '/runtime/')).sort();
		assert.deepEqual(served, [
			bundle + '/runtime/' + bundle + '.mjs'
			, bundle + '/runtime/' + bundle + '.wasm'
			, 'shared/' + wasm
			, 'shared/' + loader
		].sort(), bundle);
		for(const path of served) assert.equal(sha256(await file(path)), digests[path], path);
		// The entry file imports the loader by name, so the record and the page cannot name different runtimes.
		const imported = String(await file(bundle + '/runtime/' + bundle + '.mjs')).match(/shared\/gallery-[\w-]+\.mjs/gu);
		assert.deepEqual([...new Set(imported)], ['shared/' + loader], bundle);
	}
	return bundles;
};

test('every guide bundle loads the one shared runtime in the bundle directory', async () => {
	const bundles = await checkGuideBundles(new URL('site-smgen/constraints/bundle/', root));
	assert.ok(bundles.includes(slug) && bundles.length > 1);
});

test('a guide bundle with a leftover, malformed, or mismatched runtime is rejected', async () => {
	const scratch = await mkdtemp(join(tmpdir(), 'lean-guide-runtime-'));
	const base = pathToFileURL(scratch + '/');
	const pair = ['shared/gallery-A9_qw1-d.mjs', 'shared/gallery-7cK_g-2W.wasm'];
	const contents = new Map([
		[pair[0], 'load("gallery-7cK_g-2W.wasm")']
		, [pair[1], 'wasm bytes']
	]);
	for(const bundle of ['one', 'two'])
	{
		contents.set(bundle + '/runtime/' + bundle + '.mjs', 'import "../../shared/gallery-A9_qw1-d.mjs";');
		contents.set(bundle + '/runtime/' + bundle + '.wasm', bundle + ' bytes');
	}
	const record = (bundle, paths) => JSON.stringify({ digests: Object.fromEntries(paths.map(path => [path, sha256(contents.get(path) ?? 'absent')])) });
	const own = bundle => [bundle + '/runtime/' + bundle + '.mjs', bundle + '/runtime/' + bundle + '.wasm'];
	const write = async (path, text) => {
		await mkdir(dirname(join(scratch, path)), { recursive: true });
		await writeFile(join(scratch, path), text);
	};
	/** Write the tree in its accepted state. */
	const reset = async () => {
		await rm(scratch, { recursive: true, force: true });
		for(const [path, text] of contents) await write(path, text);
		for(const bundle of ['one', 'two']) await write(bundle + '/runtime/package-info.json', record(bundle, [...own(bundle), ...pair]));
	};
	const other = ['shared/gallery-Zz9_yX-1.mjs', 'shared/gallery-Qq3_wE-7.wasm'];
	const faults = [
		['a leftover Wasm runtime', () => write('shared/gallery-00000000.wasm', 'old')]
		, ['a leftover loader', () => write('shared/gallery-00000000.mjs', 'old')]
		, ['an unrelated file beside the runtime', () => write('shared/notes.txt', 'x')]
		, ['a record that names one shared file', () => write('two/runtime/package-info.json', record('two', [...own('two'), pair[0]]))]
		, ['a record that names another pair', () => write('two/runtime/package-info.json', record('two', [...own('two'), ...other]))]
		, ['runtime bytes that differ from the record', () => write(pair[1], 'changed bytes')]
		, ['a bundle that differs from its record', () => write('two/runtime/two.wasm', 'changed bytes')]
		, ['an entry file that imports another loader', async () => {
			contents.set('two/runtime/two.mjs', 'import "../../shared/gallery-Zz9_yX-1.mjs";');
			await write('two/runtime/two.mjs', contents.get('two/runtime/two.mjs'));
			await write('two/runtime/package-info.json', record('two', [...own('two'), ...pair]));
			contents.set('two/runtime/two.mjs', 'import "../../shared/gallery-A9_qw1-d.mjs";');
		}]
		, ['a loader that names another Wasm file', async () => {
			contents.set(pair[0], 'load("gallery-Qq3_wE-7.wasm")');
			await reset();
			contents.set(pair[0], 'load("gallery-7cK_g-2W.wasm")');
		}]
	];
	try
	{
		await reset();
		assert.deepEqual(await checkGuideBundles(base), ['one', 'two']);
		for(const [name, fault] of faults)
		{
			await reset();
			await fault();
			await assert.rejects(checkGuideBundles(base), { name: 'AssertionError' }, name);
		}
	}
	finally
	{
		await rm(scratch, { recursive: true, force: true });
	}
});

test('the page states the commit, module count, limits, and theorem that the record, wrapper, and manifest give', async () => {
	const { library } = manifest.libraries[0];
	assert.ok(route.includes('const commit = "' + library.commit + '";'));
	assert.ok(String(await read('integrations/l4yaml/stage-source.mjs')).includes('const revision = "' + library.commit + '";'));
	const modules = Object.keys(record.digests).filter(path => path.startsWith(slug + '/L4YAML/'));
	assert.equal(modules.length, 21);
	assert.ok(route.includes(', modules: ' + modules.length + '\n'));
	// The quoted theorem's module is not among the compiled ones, and the page has to say so.
	const quoted = [...route.matchAll(/file: "(L4YAML\/[\w/]+\.lean)"/gu)].map(match => match[1]);
	assert.deepEqual(quoted, ['L4YAML/Proofs/Output/EmitterScannability.lean', 'L4YAML/Output/Emitter.lean']);
	assert.equal(record.digests[slug + '/' + quoted[0]], undefined);
	assert.ok(route.includes(', compiled: false\n'));
	assert.match(record.digests[slug + '/' + quoted[1]], /^[0-9a-f]{64}$/u);
	const wrapper = String(await read('demos/' + slug + '/Yaml.lean'));
	for(const [name, unit] of [['maxBytes', 'bytes'], ['maxTokens', 'tokens'], ['maxDepth', 'levels'], ['maxNodes', 'values']])
	{
		const value = Number(new RegExp('^def ' + name + ' : Nat := (\\d+)$', 'mu').exec(wrapper)[1]);
		assert.ok(route.includes(value.toLocaleString('en-US') + ' ' + unit), name);
	}
	assert.ok(route.includes(library.name + ' ' + library.version));
});

test('the demo tests the documents the adoption guide offers', async () => {
	// The 24 compared documents include the guide's ten. The demo keeps its own copy,
	// so the guide's files stay the guide's. When the guide's list changes, copy it to demos/lean-yaml/scenario.mjs
	// and regenerate demos/lean-yaml/expected.json as that folder's README describes.
	const { scenarios: guide } = await import('../site-smgen/l4yaml/scenarios.mjs');
	const { scenarios: copy } = await import('../demos/' + slug + '/scenario.mjs');
	assert.deepEqual(copy, guide);
	assert.equal(guide.flatMap(scenario => scenario.variants).length, 10);
});

test('a library demo without a proof audit has no benchmark or theorem list to back one', async () => {
	await assert.rejects(access(new URL('demos/' + slug + '/runtime/proof-audit.json', root)), { code: 'ENOENT' });
	// The gallery's checker has audited no theorem for this package, so the manifest selects none.
	assert.deepEqual(manifest.libraries[0].theorems, []);
	await assert.rejects(access(new URL('demos/' + slug + '/benchmark-workload.mjs', root)), { code: 'ENOENT' });
	assert.ok(!/\b(?:names|work):/u.test(route));
});

test('the YAML View companion shares upstream sources and runtime with the typed package', async () => {
	const prefix = slug + '-views/';
	const demo = 'demos/' + slug + '/views/';
	const bundle = 'site-smgen/constraints/bundle/' + slug + '/views/';
	const views = JSON.parse(await read(demo + 'package-info.json'));
	assert.equal(views.name, '@lean-bridge/yaml-views');
	assert.deepEqual(views, JSON.parse(await read(bundle + 'package-info.json')));
	assert.match(views.receipt, /^[0-9a-f]{64}$/u);
	for(const [file, expected] of Object.entries(record.digests))
	{
		if(file.startsWith('shared/')) assert.equal(views.digests[file], expected, file);
		if(file.startsWith(slug + '/L4YAML/') || file === slug + '/Yaml.lean')
			assert.equal(views.digests[prefix + file.slice(slug.length + 1)], expected, file);
	}
	assert.equal(sha256(await read('demos/shared/view-scope.mjs')), views.digests[prefix + 'view-scope.mjs']);
	for(const file of ['YamlViews.lean', 'lean-bridge.exports.json', 'api.mjs', 'read-cache.mjs'])
		assert.equal(sha256(await read(demo + file)), views.digests[prefix + file], file);
	for(const file of ['lean-yaml-views.mjs', 'lean-yaml-views.wasm'])
		assert.equal(sha256(await read(bundle + file)), views.digests[slug + '/views/' + file], file);
});

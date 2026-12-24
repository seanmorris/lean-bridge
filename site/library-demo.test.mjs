/** @file A library demo's folder, package record, and page agree with the manifest and the pinned upstream commit. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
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
	assert.equal(record.name, '@lean-gallery/yaml');
	for(const file of ['Yaml.lean', 'lakefile.toml', 'lean-toolchain', 'lean-bridge.exports.json'])
		assert.equal(sha256(await read('demos/' + slug + '/' + file)), record.digests[slug + '/' + file], file);
	const exports = JSON.parse(await read('demos/' + slug + '/lean-bridge.exports.json'));
	assert.deepEqual(exports.modules, [manifest.libraries[0].module]);
	assert.deepEqual(exports.exports, ['Yaml.normalize', 'Yaml.canonical', 'Yaml.parse']);
	assert.equal(exports.targets.npm.name, record.name);
	// The carried dumper patch stays the adoption guide's file. The demo's staging script reads it in place.
	assert.ok(String(await read('demos/' + slug + '/stage.mjs')).includes('"../../integrations/l4yaml", backport.patch'));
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

test('every guide bundle loads the one shared runtime in the bundle directory', async () => {
	const base = 'site-smgen/constraints/bundle/';
	const list = path => readdir(new URL(path, root)).then(names => names.sort());
	const shared = await list(base + 'shared/');
	// A runtime file left behind by an earlier build keeps serving whichever bundle still names it,
	// and that bundle's own record still matches. Allow one Wasm runtime and its one loader.
	const [loader] = shared.filter(name => /^gallery-[\w-]+\.mjs$/u.test(name));
	const [wasm] = shared.filter(name => /^gallery-[\w-]+\.wasm$/u.test(name));
	assert.deepEqual(shared, [wasm, loader].sort());
	assert.equal(String(await read(base + 'shared/' + loader)).match(/gallery-[\w-]+\.wasm/gu).every(name => name === wasm), true);
	const bundles = (await list(base)).filter(name => name !== 'shared');
	assert.ok(bundles.includes(slug) && bundles.length > 1);
	for(const bundle of bundles)
	{
		const { digests } = JSON.parse(await read(base + bundle + '/runtime/package-info.json'));
		const served = Object.keys(digests).filter(path => path.startsWith('shared/') || path.startsWith(bundle + '/runtime/')).sort();
		assert.deepEqual(served, [
			bundle + '/runtime/' + bundle + '.mjs'
			, bundle + '/runtime/' + bundle + '.wasm'
			, 'shared/' + wasm
			, 'shared/' + loader
		].sort(), bundle);
		for(const file of served) assert.equal(sha256(await read(base + file)), digests[file], file);
		// The entry file imports the loader by name, so the record and the page cannot name different runtimes.
		const imported = String(await read(base + bundle + '/runtime/' + bundle + '.mjs')).match(/shared\/gallery-[\w-]+\.mjs/gu);
		assert.deepEqual([...new Set(imported)], ['shared/' + loader], bundle);
	}
});

test('the page states the commit, module count, limits, and theorem that the record, wrapper, and manifest give', async () => {
	const { library } = manifest.libraries[0];
	assert.ok(route.includes('const commit = "' + library.commit + '";'));
	assert.ok(String(await read('demos/' + slug + '/stage.mjs')).includes('const revision = "' + library.commit + '";'));
	const modules = Object.keys(record.digests).filter(path => path.startsWith(slug + '/L4YAML/'));
	assert.equal(modules.length, 18);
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
	// The page and README say the 24 compared documents include the guide's ten. The demo keeps its own copy,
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

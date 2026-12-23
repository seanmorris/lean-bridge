/** @file Check the public demo sources and record the runtime inventory. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { verifyGalleryFiles } from '../demos/package-record.mjs';
import { allowedDemoPath, demoRedirect } from '../scripts/build-demos-site.mjs';
import { verifyPagesInventory } from '../scripts/package-pages-artifact.mjs';
import { demos, docPages, prerenderPaths } from '../site/registry.mjs';

/**
 * Measure a published file.
 *
 * @param path - Local path.
 */
async function hash(path)
{
	const bytes = await readFile(path);
	return { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

/**
 * Add checked demo assets and bind all published bytes.
 *
 * @param options - Staging and rendering inputs.
 * @param options.output - Destination for the assembled files.
 * @param options.root - Lean Bridge checkout.
 * @param options.base - Public URL prefix.
 * @param options.context - Git revision and local modification state.
 * @param options.tracked - Tracked paths in this checkout.
 * @param options.render - Render a demo by slug.
 */
export async function assemble({ output, root, base, context, tracked, render })
{
	const source = join(root, 'demos');
	await cp(source, output, {
		recursive: true
		, filter: async file => {
			const name = relative(source, file);
			if(!allowedDemoPath(name)) return false;
			if((await lstat(file)).isSymbolicLink()) throw new Error('Symlink in demo: ' + name);
			return !name.endsWith('.lean') || tracked.has('demos/' + name);
		}
	});
	const routes = {
		prerender: prerenderPaths, docs: docPages
		, demos: demos.map(({ slug, canonicalPage, artifactBase, renderingMode }) =>
			({ slug, canonicalPage, artifactBase, renderingMode }))
	};
	const artifacts = {};
	const staticFiles = {};
	for(const { slug, canonicalPage, runtimeKind, module } of demos)
	{
		const index = join(output, canonicalPage, 'index.html');
		const html = await readFile(index, 'utf8');
		assert(html.includes('<!--workbench-->'), slug);
		await writeFile(join(output, slug, 'index.html'), demoRedirect(base, slug));
		const audit = JSON.parse(await readFile(join(output, slug, 'runtime/proof-audit.json')));
		assert.equal(runtimeKind, 'package', slug);
		const { config, info: facts } = await verifyGalleryFiles(source, output, slug);
		assert(config.modules.includes(module), slug);
		if(slug === 'lean-backoff')
		{
			const home = await readFile(join(output, 'index.html'), 'utf8');
			const lines = home.replaceAll(/<[^>]+>/gu, '\n').split('\n').map(line => line.trim().replaceAll(/\s+/gu, ' '));
			for(const path of ['Backoff.lean', 'lean-toolchain', 'runtime/lean-backoff.mjs', 'runtime/lean-backoff.wasm', 'package receipt'])
			{
				const digest = path === 'package receipt' ? facts.receipt : facts.digests[slug + '/' + path];
				const label = path.split('/').at(-1);
				assert(lines.includes(label + ' ' + digest.slice(0, 12) + '…'), 'Homepage digest for ' + label);
			}
		}
		const files = {};
		for(const [file, expected] of Object.entries(audit.sourceFiles))
		{
			assert.match(file, /^[a-zA-Z][\w]*\.lean$/);
			assert.deepEqual(await hash(join(output, slug, file)), expected, slug + '/' + file);
			files[file] = await readFile(join(output, slug, file), 'utf8');
		}
		facts.example = await readFile(join(output, slug, 'example.mjs'), 'utf8');
		facts.core = files[module + '.lean'] ?? await readFile(join(output, slug, module + '.lean'), 'utf8');
		const markup = await render(slug, { facts, files });
		await writeFile(index, html.replace('<!--workbench-->', () => markup));
		for(const file of [slug + '.wasm', slug + '.mjs', 'proof-audit.json'])
		{
			const path = slug + '/runtime/' + file;
			artifacts[path] = await hash(join(output, path));
		}
	}
	await cp(join(output, '404/index.html'), join(output, '404.html'));
	await writeFile(join(output, '.nojekyll'), '');
	await writeFile(join(output, 'routes.json'), JSON.stringify(routes, null, 2));
	for(const path of (await readdir(output, { recursive: true })).sort())
	{
		const stat = await lstat(join(output, path));
		assert(!stat.isSymbolicLink(), path);
		if(stat.isFile() && !Object.hasOwn(artifacts, path)) staticFiles[path] = await hash(join(output, path));
	}
	for(const route of prerenderPaths) assert(staticFiles[route.slice(1) + 'index.html'], route);
	const identity = {
		schemaVersion: 2
		, commit: context.commit
		, sourceState: context.modified ? 'modified' : 'clean'
		, generatedAt: new Date().toISOString()
		, siteBase: base
		, routes
		, demos: demos.map(d => d.slug)
		, artifacts, staticFiles
	};
	await writeFile(join(output, 'build-identity.json'), JSON.stringify(identity, null, 2) + '\n');
	if(!context.modified) await verifyPagesInventory(output, context.commit);
}

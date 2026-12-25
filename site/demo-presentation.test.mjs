/**
 * Check that every published demo has complete reader-facing wording, a
 * gallery group and a captured thumbnail.
 *
 * @file
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import manifest from '../demos/manifest.json' with { type: 'json' };
import { demoGroups, demoPresentation, featuredDemos, wordingFor } from './demo-presentation.mjs';
import { demos, galleryDemos } from './registry.mjs';

const slugs = [...manifest.demos, ...manifest.libraries].map(demo => demo.slug);

test('every manifest demo has wording in a known group', () => {
	assert.deepEqual(Object.keys(demoPresentation).sort(), [...slugs].sort());
	for(const demo of demos)
	{
		assert.ok(demoGroups.includes(demo.group), demo.slug);
		for(const field of ['algorithm', 'scenario']) assert.match(demo[field], /^\p{Lu}.*[^.!?]$/u, demo.slug + ' ' + field);
		// Full sentences, so a card or a title block never ends mid-thought.
		for(const field of ['guarantee', 'application', 'lean']) assert.match(demo[field], /^\p{Lu}.*\.$/u, demo.slug + ' ' + field);
	}
});

test('a demo with missing or incomplete wording cannot be registered', () => {
	const complete = demoPresentation['lean-dijkstra'];
	assert.equal(wordingFor('lean-dijkstra'), complete);
	assert.throws(() => wordingFor('lean-unknown'), /No presentation wording for lean-unknown/u);
	for(const field of ['algorithm', 'scenario', 'guarantee', 'application', 'lean'])
	{
		const table = { 'lean-x': { ...complete, [field]: '' } };
		assert.throws(() => wordingFor('lean-x', table), new RegExp(`No ${field} wording for lean-x`, 'u'));
	}
	const misplaced = { 'lean-x': { ...complete, group: 'Elsewhere' } };
	assert.throws(() => wordingFor('lean-x', misplaced), /Unknown group for lean-x/u);
});

test('the gallery lists every demo once, group by group', () => {
	assert.deepEqual(galleryDemos.map(demo => demo.slug).sort(), [...slugs].sort());
	const order = galleryDemos.map(demo => demoGroups.indexOf(demo.group));
	assert.deepEqual(order, [...order].sort((a, b) => a - b));
	for(const group of demoGroups) assert.ok(galleryDemos.some(demo => demo.group === group), group);
});

test('featured demos are registered and distinct', () => {
	assert.equal(new Set(featuredDemos).size, featuredDemos.length);
	for(const slug of featuredDemos) assert.ok(slugs.includes(slug), slug);
});

test('every demo has a 640 by 360 JPEG thumbnail', async () => {
	for(const slug of slugs)
	{
		const bytes = await readFile(new URL('../site-smgen/thumbnails/' + slug + '.jpg', import.meta.url));
		// The frame header is the first baseline or progressive marker.
		let offset = 2;
		while(bytes[offset + 1] !== 0xc0 && bytes[offset + 1] !== 0xc2) offset += 2 + bytes.readUInt16BE(offset + 2);
		assert.deepEqual([bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5)], [640, 360], slug);
	}
});

/**
 * Check that every demo stage draws from the one shared palette: the stage
 * stylesheets name palette colors only, and the demo scripts hold no color
 * that is not in the palette.
 *
 * @file
 */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';

const root = join(import.meta.dirname, '..');
const read = path => readFile(join(root, path), 'utf8');
const styles = await read('site/app/styles.css');
const palette = new Map([...styles.matchAll(/--stage-([a-z]+(?:-\d+)?):\s*(#[\da-f]{6});/gu)].map(([, name, value]) => [name, value]));
const stageStyles = [
	...(await readdir(join(root, 'site/app/demos'))).filter(name => name.endsWith('.css')).map(name => 'site/app/demos/' + name)
	, 'site/app/components/workbench-page.css'
	, 'site/app/components/undo-line.css'
];
const literal = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?![\w-])|rgba?\(\s*\d[^)]*\)/giu;

/**
 * Read a hex or rgb() literal as its red, green and blue, ignoring opacity.
 *
 * @param {string} text Color literal.
 */
function channels(text)
{
	if(text.startsWith('#'))
	{
		const digits = text.length < 6 ? [...text.slice(1, 4)].map(digit => digit + digit).join('') : text.slice(1, 7);
		return digits.toLowerCase();
	}
	return text.match(/\d+(?:\.\d+)?/gu).slice(0, 3).map(part => Number(part).toString(16).padStart(2, '0')).join('');
}

test('the stage palette is twelve slates, six accents in six shades, ink, white and shadow', () => {
	const accents = ['coral', 'gold', 'mint', 'teal', 'sky', 'violet'];
	const expected = [
		...Array.from({ length: 12 }, (unused, index) => `slate-${index + 1}`)
		, 'ink', 'white', 'shadow'
		, ...accents.flatMap(accent => Array.from({ length: 6 }, (unused, index) => `${accent}-${index + 1}`))
	];
	assert.deepEqual([...palette.keys()], expected);
	assert.equal(new Set(palette.values()).size, palette.size, 'Two palette names share a color');
});

test('stage stylesheets name palette colors and write none of their own', async () => {
	for(const path of stageStyles)
	{
		const css = await read(path);
		assert.deepEqual(css.match(literal) ?? [], [], `${path}: use var(--stage-…), or color-mix() of one with transparent`);
		for(const [, name] of css.matchAll(/var\(--stage-([a-z]+(?:-\d+)?)\)/gu)) assert.ok(palette.has(name), `${path}: --stage-${name} is not in the palette`);
		// A hue computed from data is not a palette choice; a fixed hsl() color would be.
		for(const [color] of css.matchAll(/hsla?\([^)]*\)/gu)) assert.match(color, /^hsla?\(var\(/u, `${path}: ${color}`);
	}
});

test('demo scripts hold only palette colors', async () => {
	const values = new Set([...palette.values()].map(value => value.slice(1)));
	const scripts = [];
	for(const directory of (await readdir(join(root, 'demos'))).filter(name => name.startsWith('lean-')))
	{
		for(const name of await readdir(join(root, 'demos', directory)))
		{
			if(name.endsWith('.mjs') && !/test|benchmark|check|worker|runtime|server/u.test(name)) scripts.push(`demos/${directory}/${name}`);
		}
	}
	for(const name of await readdir(join(root, 'site/app/demos'))) if(name.endsWith('.tsx')) scripts.push('site/app/demos/' + name);
	let found = 0;
	for(const path of scripts)
	{
		for(const color of (await read(path)).match(literal) ?? [])
		{
			found++;
			assert.ok(values.has(channels(color)), `${path}: ${color} is not a palette color`);
		}
	}
	assert.ok(found > 0, 'The scripts were not scanned');
});

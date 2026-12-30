/**
 * Record compiler facts for the M2 diagnostic graph.
 *
 * @file
 */

// Record compiler facts in scratch. Never elaborate the candidate's Lean
// code or add its directory to the search path during verification.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = import.meta.dirname;
const work = resolve(process.argv[2]);
mkdirSync(work);
const pins = JSON.parse(readFileSync(join(root, '../m1/v1/control/pins.json')));
const prefix = execFileSync('lean', ['--print-prefix'], { encoding: 'utf8' }).trim();
const lean = join(prefix, 'bin/lean');
const opts = { cwd: work, timeout: 90000, maxBuffer: 8 << 20, encoding: 'utf8'
	, env: { ...process.env, LEAN_PATH: work, LEAN_SRC_PATH: work, LEAN_NUM_THREADS: '2' } };
const run = (...args) => execFileSync(lean, args, opts);
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
assert.equal(hash(lean), pins.leanCompilerSha256);
assert.equal(run('--version').trim(), pins.lean);
assert.equal(run('--githash').trim(), '6be762c4573d467cf3159beda61a8e74cc269a36');
const sources = {}, interfaces = {};
for(const mod of ['Portable', 'Corpus', 'Cases', 'Growth', 'Extract'])
{
	const file = mod + '.lean';
	const src = join(root, mod === 'Corpus' ? '../../vo2662' : '', file);
	sources[file] = hash(src);
	copyFileSync(src, join(work, file));
}
assert.equal(sources['Portable.lean'], pins.sources['integrations/dictionaries/Portable.lean']);
assert.equal(sources['Corpus.lean'], '259832ed1f68b1f12508f0071d50ffc0b9f306e4cc4e3577969ae0b83b289429');
for(const mod of ['Portable', 'Corpus', 'Cases'])
{
	const file = mod + '.olean';
	assert.equal(run('-o', file, mod + '.lean'), '');
	interfaces[file] = hash(join(work, file));
}
const growth = spawnSync(lean, ['Growth.lean'], opts);
assert.equal(growth.status, 1);
const diagnostic = (growth.stdout + growth.stderr).trim();
assert.match(diagnostic, /^Growth\.lean:1:0: error: \(kernel\) invalid occurrence of datatype 'Growing'.*parameters and universe levels/);
const bytes = run('Extract.lean');
const facts = JSON.parse(bytes);
assert.equal(facts.schemaVersion, 1);
for(const row of facts.controls)
	assert.ok(row.path.startsWith('Controls.') && row.error, row.path);
writeFileSync(join(work, 'compiler.json'), bytes);
const record = {
	schemaVersion: 1
	, reference: pins.base
	, lean: pins.lean
	, compiler: pins.leanCompilerSha256
	, sources, interfaces, diagnostic, facts: hash(join(work, 'compiler.json')) };
writeFileSync(join(work, 'inputs.json'), JSON.stringify(record, null, 2) + '\n');
console.log('Fresh Lean extraction and kernel rejection passed');

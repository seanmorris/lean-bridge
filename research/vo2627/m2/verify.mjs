/**
 * Reconcile saved evidence with a fresh compiler run.
 *
 * @file
 */

import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { diagnose, compareEvidence, digest } from './diagnose.mjs';
const saved = join(import.meta.dirname, 'evidence');
const fresh = process.argv[2] ? resolve(process.argv[2]) : saved;
const load = (dir, file) => JSON.parse(readFileSync(join(dir, file)));
const compiler = load(fresh, 'compiler.json');
compareEvidence(compiler, load(saved, 'compiler.json'));
compareEvidence(load(fresh, 'inputs.json'), load(saved, 'inputs.json'));
assert.equal(digest(readFileSync(join(fresh, 'compiler.json'))), load(fresh, 'inputs.json').facts);
const graph = diagnose(compiler);
compareEvidence(graph, load(saved, 'diagnostic.json'));
const corpus = graph.outcomes.filter(row => row.path.startsWith('Probe.'));
const passed = rows => rows.filter(row => row.status === 'valid').length;
console.log('Closed applications', graph.nodes.length, '| Components', graph.components.length, '| Recursive groups', graph.components.filter(c => c.length > 1 || graph.nodes.find(n => n.id === c[0]).edges.some(e => e.to === c[0])).length);
console.log('Original declarations', passed(corpus), 'valid of', corpus.length, '| All declarations', passed(graph.outcomes), 'valid of', graph.outcomes.length);
for(const row of corpus.filter(row => row.status === 'refused'))
{
	const { code, path } = row.problems[0];
	console.log(code.padEnd(16), path);
}
console.log('Diagnostic graph verified. No package emitted.');

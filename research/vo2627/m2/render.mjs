/**
 * Write the diagnostic inspector with its embedded evidence.
 *
 * @file
 */

// Self-contained file. Only the diagnostic graph is embedded.
import { readFileSync, writeFileSync } from 'node:fs';
const template = readFileSync(new URL('inspector.html', import.meta.url), 'utf8');
const graph = JSON.parse(readFileSync(new URL('evidence/diagnostic.json', import.meta.url)));
const data = JSON.stringify(graph).replaceAll('<', '\\u003c');
writeFileSync(process.argv[2], template.replace('INSERT_DIAGNOSTIC_JSON', () => data));

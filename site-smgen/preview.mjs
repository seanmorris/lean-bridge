/** @file Serve the assembled SMGen output on a loopback port. */
import { readFile } from 'node:fs/promises';
import { startPreview } from './serve.mjs';

const root = import.meta.dirname + '/dist';
const { siteBase: base } = JSON.parse(await readFile(root + '/build-identity.json'));
const server = await startPreview(base, Number(process.env.PREVIEW_PORT ?? 0));
console.log('Lean Bridge · SMGen preview:', server.url);

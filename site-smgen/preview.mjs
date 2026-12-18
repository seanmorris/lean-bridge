/** @file Serve the assembled SMGen output on a loopback port. */
import { readFile } from 'node:fs/promises';
import { startSiteServer } from '../site/serve.mjs';

const root = import.meta.dirname + '/dist';
const { siteBase: base } = JSON.parse(await readFile(root + '/build-identity.json'));
const server = await startSiteServer({ root, base });
console.log('Lean Bridge · SMGen preview:', server.url);

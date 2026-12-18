/** @file Recheck every registered proof, Lean test and receipt without linking Wasm. */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { demos } from '../site/registry.mjs';

for(const { slug } of demos)
{
	console.log('Checking', slug);
	const build = resolve(import.meta.dirname, '../demos', slug, 'build.sh');
	execFileSync('bash', [build, '--proof-only'], { stdio: 'inherit' });
}

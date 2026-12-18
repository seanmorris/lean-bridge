/** @file Exercise the historical handoff observer against its original, authenticated test probe. */
import assert from "node:assert/strict";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";

/**
 * Verifier workflows already run inside the candidate checkout. When running
 * locally against the repaired tree, restore just the old probe in scratch.
 *
 * @param probe - Original test helper name.
 * @param digest - Pinned producer digest.
 */
export async function originalProbe(probe, digest)
{
	const path = join("tests/helpers", probe), current = await readFile(path);
	if(sha256(current) === digest) return current;
	const { beforeInstalledReleaseSource } = await import("./installed-release-source-history.mjs");
	const bytes = Buffer.from(beforeInstalledReleaseSource(path, current, digest));
	assert.equal(sha256(bytes), digest, path);
	return bytes;
}

/**
 * Supply the actual test and its directly staged helpers to the observer.
 * Only the probe differs from the checkout. Its own imports stay relative.
 *
 * @param dir - Private scratch directory owned by the test.
 * @param test - Test filename.
 * @param chain - Helpers copied by the observer, ending with the original probe.
 * @param digest - Required probe digest.
 */
export async function candidateProbeTestRoot(dir, test, chain, digest)
{
	const probe = chain.at(-1), path = join("tests/helpers", probe);
	const bytes = await originalProbe(probe, digest);
	if(bytes.equals(await readFile(path))) return resolve(".");
	const root = join(dir, "original"), helpers = join(root, "tests/helpers");
	await mkdir(helpers, { recursive: true });
	await symlink(resolve("src"), join(root, "src"));
	await symlink(resolve("tests", test), join(root, "tests", test));
	await writeFile(join(helpers, probe), bytes, { flag: "wx" });
	const links = new Set(chain);
	for(const name of chain)
	{
		const body = name === probe ? bytes.toString() : await readFile(join("tests/helpers", name), "utf8");
		for(const match of body.matchAll(/from ["']\.\/([a-z0-9-]+\.mjs)["']/gu)) links.add(match[1]);
	}
	links.delete(probe);
	for(const name of links) await symlink(resolve("tests/helpers", name), join(helpers, name));
	return root;
}

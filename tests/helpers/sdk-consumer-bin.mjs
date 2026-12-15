/** @file Stage a consumer outside the verified SDK using its public bin/lib layout. */
import assert from "node:assert/strict";
import { mkdir, readFile, realpath, symlink } from "node:fs/promises";
import { join, relative } from "node:path";

/**
 * Create a fresh deployment so a relocated consumer cannot pick up the first
 * installation's library link. Keep binaries out of the SDK's file inventory.
 *
 * @param deployment - New application directory owned by the test.
 * @param sdk - Installed SDK supplying both the link flags and the libraries.
 */
export async function prepareSdkBin(deployment, sdk)
{
	await mkdir(deployment);
	const bin = join(deployment, "bin");
	await mkdir(bin);
	await symlink(relative(deployment, join(sdk, "lib")), join(deployment, "lib"));
	return bin;
}

/**
 * Install two components side by side, sharing only identical libraries.
 * Inputs have already passed the caller's per-file manifest verification.
 *
 * @param deployment - New consumer-owned installation.
 * @param prefixes - Independently verified SDK prefixes.
 */
export async function prepareSharedSdkBin(deployment, prefixes)
{
	const lib = join(deployment, "lib"), bin = join(deployment, "bin");
	await mkdir(deployment);
	await mkdir(bin);
	await mkdir(lib);
	const libraries = new Map();
	for(const prefix of prefixes)
	{
		const manifest = JSON.parse(await readFile(join(prefix, "lean-bridge-package.json"), "utf8"));
		for(const [file, entry] of Object.entries(manifest.files))
		{
			if(!/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(file)) continue;
			if(libraries.has(file))
			{
				assert.equal(libraries.get(file), entry.sha256, "conflicting SDK libraries: " + file);
				continue;
			}
			libraries.set(file, entry.sha256);
			await symlink(relative(lib, join(prefix, file)), join(deployment, file));
		}
	}
	return bin;
}

/**
 * Resolve the loader's literal bin/../lib path and compare the actual provider.
 *
 * @param output - Complete ldd output.
 * @param prefix - Verified package directory.
 * @param libraries - Required shared object names.
 */
export async function assertSdkLibraries(output, prefix, libraries)
{
	const loads = [...output.matchAll(/^\s*(\S+) => (\/[^\n]+?) \(0x[\da-f]+\)$/gmu)];
	for(const name of libraries)
	{
		const entries = loads.filter(match => match[1] === name);
		assert.equal(entries.length, 1, name + ": " + output);
		assert.equal(await realpath(entries[0][2]), await realpath(join(prefix, "lib", name)), name);
	}
}

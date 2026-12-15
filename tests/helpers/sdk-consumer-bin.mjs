/** @file Stage a consumer outside the verified SDK using its public bin/lib layout. */
import { mkdir, symlink } from "node:fs/promises";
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

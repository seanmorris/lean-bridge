/** @file Populate a fresh, private plugin repository without seeding any application packages. */
import assert from "node:assert/strict";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { lockedMavenRecord, readMavenLock, verifyMavenSeedMembers } from "./candidate-jvm-maven-prerequisites.mjs";

/**
 * Authenticate the archive and every member before writing anything. Local
 * callers without a feed retain the existing bounded online bootstrap.
 *
 * @param directory - Absent private Maven repository.
 * @param archive - Optional path to the pinned third-party feed.
 */
export async function seedConsumerMaven(directory, archive = process.env.LEAN_BRIDGE_CONSUMER_MAVEN_FEED)
{
	if(archive === undefined) return false;
	const stat = await lstat(archive);
	assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 24 * 1024 ** 2);
	const members = verifyMavenSeedMembers(await readFile(archive), lockedMavenRecord(await readMavenLock()));
	await mkdir(directory);
	for(const [path, bytes] of members)
	{
		const target = join(directory, path);
		await mkdir(dirname(target), { recursive: true });
		await writeFile(target, bytes, { flag: "wx" });
	}
	return true;
}

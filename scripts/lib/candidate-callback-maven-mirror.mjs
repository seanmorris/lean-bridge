/** @file Give only the frozen author's Maven bootstrap a local mirror. Installed consumers keep their original offline resolver. */
import assert from "node:assert/strict";
import {lstat, readFile, realpath} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";

export const callbackJvmLibraries = {
	"org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar": "65d12d85a3b865c160db9147851712a64b10dadd68b22eea22a95bf8a8670dca"
	, "org/jetbrains/annotations/13.0/annotations-13.0.jar": "ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478"
};

/**
 * Check the local Maven mirror used by the callback clients.
 *
 * @param root - Root directory for this isolated replay.
 */
export async function checkCallbackMavenMirror(root)
{
	const seed = await realpath(root);
	await assert.rejects(lstat(join(seed, "org/leanbridge")), {code: "ENOENT"}, "A dependency mirror cannot supply the component being tested");
	for(const [path, digest] of Object.entries(callbackJvmLibraries))
	{
		assert.equal(sha256(await readFile(join(seed, path))), digest, path);
	}
	return seed;
}

// Pin the seam to the one original author-side mirror. Do not replace the
// install-file or classpath goals, enable an ambient repository, or edit a caller.
/**
 * Resolve callback tool paths against the seeded Maven repository.
 *
 * @param original - Original producer or client evidence.
 * @param seed - Seed repository used to resolve Maven tooling.
 */
export function localCallbackMavenTools(original, seed)
{
	const central = "https://repo.maven.apache.org/maven2";
	const tag = "<url>" + central + "</url>";
	assert.equal(original.split(central).length, 2);
	assert.ok(original.includes(tag));
	const url = pathToFileURL(seed).href.replaceAll("&", "&amp;").replaceAll("'", "%27");
	return original.replace(tag, "<url>" + url + "</url>");
}

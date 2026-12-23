/** @file Select a strict installation path from both receipt-verified CPAN archives. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { basename } from "node:path";

/**
 * Require prebuilt XS whenever the archives include it. Only source-only
 * pairs may use the local compiler.
 *
 * @param paths - Verified archives, runtime first and component second.
 */
export function cpanXsMode(paths)
{
	assert.equal(paths.length, 2);
	const modes = paths.map(path => {
		const root = basename(path, ".tar.gz");
		const manifest = JSON.parse(execFileSync("tar", ["-xOzf", path, root + "/lean-bridge-package.json"]));
		assert.equal(manifest.schemaVersion, 1);
		assert.equal(manifest.ecosystem, "cpan");
		assert.ok(Array.isArray(manifest.prebuilt));
		if(manifest.prebuilt.length) return "prebuilt-only";
		assert.match(manifest.xs, /^[A-Za-z0-9_]+\.xs$/u);
		assert.match(manifest.files[manifest.xs], /^[0-9a-f]{64}$/u);
		return "build-xs";
	});
	assert.equal(modes[0], modes[1], "Runtime and component disagree about prebuilt XS");
	return modes[0];
}

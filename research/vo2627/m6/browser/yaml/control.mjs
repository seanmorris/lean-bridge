/**
 * Build the ordinary YAML views package from the same sources in the same
 * environment, as a control. Run it from the root of an engine tree like
 * build.mjs. The three arguments are the Lean source directory with its
 * ordinary export configuration, a work directory, and the file that pins
 * the ordinary archives.
 *
 * If this environment builds what the earlier ordinary build produced, byte
 * for byte, then any difference in the reviewed package comes from the
 * route and not from the machine.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [sourceRoot, workRoot, pins] = process.argv.slice(2).map(path => resolve(path));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const project = join(workRoot, "ordinary-project"), release = join(workRoot, "ordinary-release");
cpSync(sourceRoot, project, { recursive: true });
const { buildCanonicalProject } = await import(pathToFileURL(join(process.cwd(), "src/build/canonical-build.mjs")).href);
await buildCanonicalProject({
	projectRoot: project
	, outputRoot: release
	, targets: ["npm"]
	, environment: process.env
	, onProgress: progress => console.log(progress.message)
});
const receipt = JSON.parse(readFileSync(join(release, "package-set-receipt.json")));
const pinned = new Map(JSON.parse(readFileSync(pins)).map(item => [item.name, item.sha256]));
const archives = receipt.packages.map(item => {
	const [artifact] = item.artifacts, name = basename(artifact.path);
	const sha256 = digest(readFileSync(join(release, artifact.path)));
	assert.equal(sha256, artifact.sha256);
	assert.equal(sha256, pinned.get(name), `${name} differs from the earlier ordinary build`);
	return { name, sha256 };
});
assert.equal(archives.length, 2);
writeFileSync(join(workRoot, "control.json"), JSON.stringify({ route: "ordinary", reproduced: archives }, null, 2) + "\n");
console.log("This environment reproduces the earlier ordinary archives:", archives.map(item => item.name).join(", "));

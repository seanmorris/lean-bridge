/** @file Bind an installed Alpha extension run to the current PHP projection. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
	createPhpNativeReleaseManifest, generatePhpNativePackageSources, readPhpNativePackageInputs
} from "../../../src/backends/php/native-package.mjs";
import { sha256 } from "../../../src/capsule/node.mjs";

const root = resolve(process.argv[2]);
const manifestPath = "poc/lean-link-spike/bindings/php-native.package.json";
const inputs = await readPhpNativePackageInputs({ projectRoot: process.cwd(), manifestPath });
const generated = generatePhpNativePackageSources(inputs);
const metadata = "share/lean-bridge/";
const releaseFile = metadata + "release-manifest.json";
const releaseBytes = await readFile(join(root, releaseFile));
const release = JSON.parse(releaseBytes);
const { observedTarget } = release;
assert.equal(observedTarget.threadSafety, inputs.manifest.target.threadSafety);
assert.equal(observedTarget.version, execFileSync("php", ["-n", "-r", "echo PHP_VERSION;"], { encoding: "utf8" }));

const artifacts = {};
for(const { path } of release.artifacts)
{
	assert.ok(path.split("/").every(part => part && part !== "." && part !== ".." && part !== "__proto__"));
	artifacts[path] = await readFile(join(root, path));
}
assert.deepEqual(release, createPhpNativeReleaseManifest({ ...inputs, generated, artifacts, observedTarget }));
const files = { ...artifacts, [releaseFile]: releaseBytes };
const checksums = Object.keys(files).sort((a, b) => a.localeCompare(b))
	.map(path => sha256(files[path]) + "  " + path).join("\n") + "\n";
assert.equal(await readFile(join(root, metadata, "sha256.txt"), "utf8"), checksums);
for(const [kind, directory] of Object.entries({
	composer: "share/php/component/"
	, runtime: metadata + "sources/runtime/"
	, zend: metadata + "sources/extension/"
})) {
	for(const [file, source] of Object.entries(generated[kind]))
	{
		// The build replaces config.m4 paths with reproducible build paths.
		if(kind === "zend" && file === "config.m4") continue;
		assert.equal(artifacts[directory + file].toString(), source, file);
	}
}
const consumer = "scripts/test-php-native-package-consumer.mjs";
const calls = JSON.parse(execFileSync(process.execPath, [consumer, "--package", root]));
console.log(JSON.stringify({
	package: release.packageId, php: observedTarget.version
	, threadSafety: observedTarget.threadSafety
	, releaseSha256: sha256(releaseBytes)
	, bindingIrSha256: release.bindingIr.semanticSha256
	, extensionSha256: sha256(artifacts[inputs.manifest.artifacts.extension])
	, runtimeSha256: sha256(artifacts[inputs.manifest.artifacts.runtimeLibrary])
	, consumerSha256: sha256(await readFile(consumer))
	, argumentsSha256: sha256(await readFile("tests/fixtures/php-strict-arguments.php"))
	, boundariesSha256: sha256(await readFile("tests/fixtures/php-uint32-boundaries.php"))
	, calls
}, null, 2));

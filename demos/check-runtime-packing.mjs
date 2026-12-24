/** @file Repack an owned demo and compare it with a retained effects handoff. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { packIsolatedNpm } from "../src/build/canonical-build.mjs";
import { readVerifiedPackageSetReceipt } from "../src/release/package-set-receipt.mjs";
import { sha256 } from "../src/capsule/node.mjs";

const [dijkstra, backoff] = process.argv.slice(2);
if(!dijkstra || !backoff || process.argv.length !== 4)
	throw new Error("Usage: node demos/check-runtime-packing.mjs <dijkstra-handoff> <backoff-handoff>");

const archive = async (root, profile) => {
	const receiptPath = join(root, "package-set-receipt.json");
	const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath });
	const runtime = receipt.packages.find(p => p.role === "runtime");
	const component = receipt.packages.find(p => p.role === "component");
	assert.equal(runtime.profile, profile);
	assert.equal(component.requires[0].name, runtime.name);
	assert.equal(component.requires[0].version, runtime.version);
	return readFile(join(root, runtime.artifacts[0].path));
};

const effects = await archive(resolve(backoff, "release/packages/npm"), "javascript-wasm-sync-io-v1");
const scratch = await mkdtemp(join(tmpdir(), "lean-gallery-package-test-"));
try
{
	const npm = join(scratch, "npm");
	await packIsolatedNpm({
		componentRoot: resolve(dijkstra, "release/javascript-wasm/component")
		, engineRoot: process.env.GALLERY_ENGINE_ROOT
		, runtimeRoot: resolve("build/gallery/runtime")
		, outputRoot: npm
	});
	const owned = await archive(npm, "javascript-wasm-owned-v1");
	assert.equal(sha256(owned), sha256(effects), "Dijkstra and Backoff must share one runtime archive");
	console.log("Verified shared runtime SHA-256:", sha256(owned));
}
finally
{
	await rm(scratch, { recursive: true, force: true });
}

/**
 * One runtime coordinate must identify one archive across every npm builder.
 *
 * @file
 */
import assert from "node:assert/strict";
import { join, posix, resolve } from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import test from "node:test";
import { assembleComponentNpmRuntime } from "../src/release/component-npm-package.mjs";
import { createDeterministicTarGzFromFiles } from "../src/release/deterministic-archive.mjs";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";

// The gallery job supplies actual owned and synchronous IO packages. A test
// that assembles both in this process cannot detect a host/engine split.
const handoffs = process.env.LEAN_BRIDGE_GALLERY_HANDOFFS;
test("locked packing reproduces the effects runtime from an owned component", {
	skip: !handoffs, timeout: 120000
}, async t => {
	const { packIsolatedNpm } = await import("../src/build/canonical-build.mjs");
	const { readVerifiedPackageSetReceipt } = await import("../src/release/package-set-receipt.mjs");
	const outputRoot = await mkdtemp(join(tmpdir(), "lean-gallery-package-test-"));
	t.after(() => rm(outputRoot, { recursive: true, force: true }));
	const archive = async (root, profile) => {
		const receiptPath = join(root, "package-set-receipt.json");
		const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath });
		const runtime = receipt.packages.find(p => p.role === "runtime");
		const component = receipt.packages.find(p => p.role === "component");
		assert.equal(runtime.profile, profile);
		assert.equal(component.requires[0].version, runtime.version);
		return readFile(join(root, runtime.artifacts[0].path));
	};
	const npm = join(outputRoot, "npm");
	await packIsolatedNpm({
		componentRoot: resolve(handoffs, "dijkstra/release/javascript-wasm/component")
		, engineRoot: process.env.GALLERY_ENGINE_ROOT
		, runtimeRoot: resolve("build/gallery/runtime"), outputRoot: npm
	});
	const effects = await archive(join(handoffs, "backoff/release/packages/npm"), "javascript-wasm-sync-io-v1");
	const owned = await archive(npm, "javascript-wasm-owned-v1");
	assert.equal(sha256(owned), sha256(effects));
});

const requirement = { kind: "content-addressed-peer", artifactIncluded: false
	, abiVersion: 1, leanCommit: "a".repeat(40), patchSetSha256: "b".repeat(64)
	, profile: "side-lazy", shared: true
	, requiredImports: ["memory", "__indirect_function_table"] };
const inputs = { mainModule: Buffer.from("prepared runtime bytes")
	, mainWasm: Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]) };
const archive = runtime => createDeterministicTarGzFromFiles({ sourceDateEpoch: 1
	, files: [...runtime.files].map(([path, bytes]) => ({ path: `package/${path}`
		, bytes: Buffer.from(bytes), mode: 0o644 })) });

const relativeImports = source => [
	...source.matchAll(/\bfrom\s+["'](\.[^"']+)["']/gu)
	, ...source.matchAll(/\bimport\s*(?:\(\s*)?["'](\.[^"']+)["']/gu)
].map(match => match[1]);

const assertClosedRuntimeModules = runtime => {
	for(const [path, bytes] of runtime.files)
	{
		if(!path.endsWith(".mjs")) continue;
		for(const specifier of relativeImports(Buffer.from(bytes).toString("utf8")))
		{
			const dependency = posix.normalize(posix.join(posix.dirname(path), specifier));
			assert.ok(runtime.files.has(dependency), `${path} imports missing ${dependency}`);
		}
	}
};

test("equivalent copied and owned runtime metadata produces identical npm bytes", async () => {
	const ordinary = await assembleComponentNpmRuntime({ ...inputs, runtimeRequirement: requirement });
	const restored = await assembleComponentNpmRuntime({ ...inputs, runtimeRequirement: JSON.parse(canonicalJson(requirement)) });
	const reversed = await assembleComponentNpmRuntime({ ...inputs, runtimeRequirement: Object.fromEntries(Object.entries(requirement).reverse()) });
	for(const other of [restored, reversed])
	{
		assert.equal(other.version, ordinary.version);
		assert.equal(other.runtimeIdentity, ordinary.runtimeIdentity);
		assert.deepEqual(other.files, ordinary.files, "One coordinate must identify exactly the same files");
		assert.deepEqual(archive(other), archive(ordinary));
	}
	const metadata = JSON.parse(ordinary.files.get("package.json"));
	assert.equal(ordinary.files.get("package.json"), canonicalJson(metadata));
	assert.equal(metadata.leanBridge.runtimeIdentity, sha256(ordinary.files.get("runtime-identity.json")));
	assert.ok(ordinary.files.has("internal/binding-ir/default-value.mjs"));
	assertClosedRuntimeModules(ordinary);
});

test("runtime metadata and binary changes retain distinct content-addressed coordinates", async () => {
	const original = await assembleComponentNpmRuntime({ ...inputs, runtimeRequirement: requirement });
	const variants = [{ mainModule: Buffer.from("changed runtime") }
		, { mainWasm: Buffer.from("changed binary") }
		, { runtimeRequirement: { ...requirement, patchSetSha256: "c".repeat(64) } }];
	for(const override of variants)
	{
		const changed = await assembleComponentNpmRuntime({ ...inputs, runtimeRequirement: requirement, ...override });
		assert.notEqual(changed.version, original.version);
		assert.notEqual(sha256(archive(changed)), sha256(archive(original)));
	}
});

/**
 * Tests the universal release bundle behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { validatePackagingBackendPlan } from "../src/release/backend-policy.mjs";
import {
	assertCoreArtifactSetUnchanged,
	createCoreArtifactSetManifest,
} from "../src/release/core-artifact-set.mjs";
import {
	buildUniversalReleaseBundle,
	listBundleFiles,
} from "../src/release/universal-release-bundle.mjs";
import {
	canonicalPackageManifestJson,
	hashCanonicalPackageManifest,
	parseCanonicalPackageManifest,
} from "../src/release/canonical-package-manifest.mjs";
import { readVerifiedCanonicalBundle } from "../src/release/canonical-bundle-input.mjs";
import { collectModuleClosure, moduleSpecifiers } from "./helpers/module-closure.mjs";

const revision = "ee22db2b1a8ab6360c79d22f574b2bcc17bb909d";
const sha256 = value => createHash("sha256").update(value).digest("hex");

const withBundles = async operation => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-universal-bundle-"));
	try
	{
		const first = join(scratch, "first");
		const second = join(scratch, "second");
		const options = {
			projectRoot: process.cwd()
			, coreRoot: "build/lean-link-spike"
			, revision
			, sourceDateEpoch: 1786261809
		};
		const firstResult = await buildUniversalReleaseBundle({ ...options, outputRoot: first });
		const secondResult = await buildUniversalReleaseBundle({ ...options, outputRoot: second });
		return await operation({ first, second, firstResult, secondResult });
	} finally
	{
		await rm(scratch, { recursive: true, force: true });
	}
};

test("core source boundary includes compiler inputs and excludes packaging backends", async () => {
  const boundary = JSON.parse(await readFile("nix/core-source-boundary.json", "utf8"));
  const included = path => boundary.includedFiles.includes(path)
    || boundary.includedDirectoryPrefixes.some(prefix => path === prefix || path.startsWith(`${prefix}/`));
  for(const required of [
    "scripts/build-lean-link-spike.sh"
    , "poc/lean-link-spike/Alpha.lean"
    , "src/abi/value-frame.mjs"
    , "src/binding-ir/canonical.mjs"
    , ...JSON.parse(await readFile("bridge.config.json", "utf8")).toolchains.lean.patches
  ]) assert.equal(included(required), true, required);
  for(const excluded of [
    "src/release/backend-policy.mjs"
    , "src/release/universal-release-bundle.mjs"
    , "src/backends/javascript/generate.mjs"
    , "src/binding-ir/package-gate.mjs"
    , "scripts/build-universal-release-bundle.mjs"
    , "poc/lean-link-spike/bindings/php-native.package.json"
    , "poc/lean-link-spike/bindings/php-wasm.package.json"
    , "tests/universal-release-bundle.test.mjs"
  ]) assert.equal(included(excluded), false, excluded);

  for(const path of await collectModuleClosure("scripts/generate-lean-link-projection.mjs"))
{
    assert.equal(included(path), true, `core source boundary omits ${path}`);
}
});

test("module closure follows real dependencies and ignores specifiers in generated text", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-module-closure-"));
  try
  {
    const write = (name, source) => writeFile(join(scratch, name), source);
    await write("entry.mjs", 'import { a } from "./direct.mjs";\nexport { b } from "./reexported";\nexport const load = () => import("./dynamic.mjs");\nexport const text = a + b;\n');
    await write("direct.mjs", 'export const a = `import { runtime } from "./phantom.mjs";`;\n');
    await write("reexported.mjs", '// import { c } from "./comment.mjs"\n/* from "./block.mjs" */\nexport const b = \'from "./quoted.mjs"\';\nexport const pattern = /import\\("\\.\\/phantom.mjs"\\)/;\n');
    // A dynamic import inside a template interpolation is a real dependency.
    await write("dynamic.mjs", 'export const d = 1;\nexport const nested = () => `${import("./interpolated.mjs")}`;\n');
    await write("interpolated.mjs", "export const e = 1;\n");
    // Dependencies come from import, re-export and dynamic import syntax, with extension inference.
    assert.deepEqual(await collectModuleClosure(join(scratch, "entry.mjs"))
      , ["direct.mjs", "dynamic.mjs", "entry.mjs", "interpolated.mjs", "reexported.mjs"].map(name => join(scratch, name)).sort());
    // Generated-code templates, comments, plain strings and regular expressions never create a dependency.
    await write("template.mjs", 'export const lines = [\n  `import { runtime } from "./internal/runtime.mjs";`\n  , \'import "./missing.mjs";\'\n  , String(/import\\("\\.\\/missing.mjs"\\)/)\n];\n');
    assert.deepEqual(await collectModuleClosure(join(scratch, "template.mjs")), [join(scratch, "template.mjs")]);
    assert.deepEqual(moduleSpecifiers('import("./a.mjs"); import(`./${name}.mjs`); import(x); export * from "./b"; export { y } from "node:fs"; import z from "./c.json" with { type: "json" };')
      , ["./a.mjs", "./b", "./c.json"]);
  } finally
  {
    await rm(scratch, { recursive: true, force: true });
  }
});

test("universal bundle is byte-identical across clean assembly roots", async () => withBundles(async ({ first, second, firstResult, secondResult }) => {
  assert.equal(firstResult.manifestSha256, secondResult.manifestSha256);
  assert.equal(firstResult.coreArtifactSetSha256, secondResult.coreArtifactSetSha256);
  assert.deepEqual(await listBundleFiles(first), await listBundleFiles(second));
  for(const path of await listBundleFiles(first))
{
    assert.deepEqual(await readFile(join(first, path)), await readFile(join(second, path)), path);
}
}));

test("canonical manifest inventories every release artifact with its actual bytes", async () => withBundles(async ({ first, firstResult }) => {
  const source = await readFile(join(first, "canonical-package.json"), "utf8");
  const manifest = parseCanonicalPackageManifest(source);
  assert.equal(source, canonicalPackageManifestJson(manifest));
  assert.equal(sha256(source), firstResult.manifestSha256);
  assert.equal(hashCanonicalPackageManifest(manifest), firstResult.manifestSha256);
  assert.equal(manifest.artifacts.length, firstResult.artifactCount);
  assert.equal(firstResult.artifactCount, 111);
  for(const artifact of manifest.artifacts)
{
    const bytes = await readFile(join(first, artifact.path));
    assert.equal(bytes.length, artifact.bytes, artifact.path);
    assert.equal(sha256(bytes), artifact.sha256, artifact.path);
}
  assert.deepEqual(firstResult.generatedBackends, ["c", "cpp", "dotnet", "javascript", "jvm", "php", "python", "ruby", "rust", "wit"]);
  assert.equal(manifest.artifacts.some(item => item.path === "bindings/javascript/index.d.ts"), true);
  assert.equal(manifest.artifacts.some(item => item.path === "bindings/c/include/lean_alpha.h"), true);
  assert.equal(manifest.artifacts.some(item => item.path === "runtime/javascript/alpha-descriptor.json"), true);
  assert.equal(manifest.artifacts.some(item => item.path === "runtime/javascript/src/binding-ir/default-value.mjs"), true);
  assert.equal(manifest.artifacts.some(item => item.path === "validators/src/binding-ir/default-value.mjs"), true);
  const npm = manifest.packages.find(item => item.ecosystem === "npm");
  assert.equal(npm.eligible, true);
  assert.equal(npm.target, "node-esm");
  assert.equal(npm.publicArtifacts.includes("javascript-library-loader"), true);
  const bundledValidator = await import(`${pathToFileURL(join(first, "validators/src/release/canonical-package-manifest.mjs")).href}?bundle-test`);
  assert.equal(bundledValidator.validateCanonicalPackageManifest(manifest), true);
}));

test("canonical bundle verification rejects extra manifest bytes", async () => withBundles(async ({ first }) => {
  const path = join(first, "canonical-package.json");
  await writeFile(path, `${await readFile(path, "utf8")}\n`);
  await assert.rejects(
    readVerifiedCanonicalBundle(first),
    /canonical package manifest is not canonical JSON/,
  );
}));

test("provenance and SBOM name the exact compiled core identity", async () => withBundles(async ({ first, firstResult }) => {
  const provenance = JSON.parse(await readFile(join(first, "metadata/provenance.intoto.json"), "utf8"));
  const sbom = JSON.parse(await readFile(join(first, "metadata/sbom.spdx.json"), "utf8"));
  const core = JSON.parse(await readFile(join(first, "metadata/core-artifact-set.json"), "utf8"));
  assert.equal(core.identitySha256, firstResult.coreArtifactSetSha256);
  assert.equal(provenance.predicate.runDetails.metadata.invocationId, core.identitySha256);
  assert.equal(sbom.packages[0].checksums[0].checksumValue, core.identitySha256);
  assert.deepEqual(provenance.subject.map(item => item.digest.sha256), core.files.map(item => item.sha256));
}));

test("packaging policy changes cannot mutate the compiled artifact set", async () => {
  const before = await createCoreArtifactSetManifest("build/lean-link-spike");
  const plan = {
    schemaVersion: 1
    , backend: "npm-v2"
    , ecosystem: "npm"
    , bundle: { id: "poc/lean-alpha@0.0.0", manifestSha256: "a".repeat(64) }
    , compilerAccess: false
    , scriptPolicy: "disabled"
    , versionSource: "canonical-manifest"
    , semanticSource: "canonical-manifest"
    , operations: ["arrange", "render-registry-metadata", "archive"]
    , commands: ["tar --create package"]
    , coreArtifacts: before.files.map(file => ({
      sourcePath: file.path
      , packagePath: `package/${file.path}`
      , sourceSha256: file.sha256
      , packageSha256: file.sha256
    }))
  };
  assert.equal(validatePackagingBackendPlan(plan), true);
  const after = await createCoreArtifactSetManifest("build/lean-link-spike");
  assert.equal(assertCoreArtifactSetUnchanged(before, after), true);
});

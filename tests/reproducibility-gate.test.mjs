/**
 * Tests the reproducibility gate behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { constants } from "node:fs";
import { access, chmod, mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { canonicalJson } from "../src/capsule/node.mjs";
import {
	classifyReleasePath,
	collectReleaseInventory,
	collectReleaseTree,
	compareReleaseInventories,
	compareReleaseTrees,
	verifyReleaseInventory,
} from "../src/release/reproducibility.mjs";
import {
	prepareCleanGitSources,
	ReproducibilityGateError,
	runReproducibilityGate,
	verifyReleaseAuthorization,
} from "../src/release/reproducibility-gate.mjs";
import {
	publicationCoordinateFor,
	publicationDestinationFor,
	verifyPublishManifest,
	writePublishManifest,
} from "../src/release/publish-manifest.mjs";
import {
	authorizePublication,
	createPublicationSignerPolicy,
	verifyPublicationAttestation,
} from "../src/release/publication-attestation.mjs";
import { rehearseRelease } from "../src/release/release-rehearsal.mjs";
import { buildUniversalReleaseBundle } from "../src/release/universal-release-bundle.mjs";

const execute = promisify(execFile);

test("managed registries have closed destinations, credentials, and coordinates", () => {
  assert.deepEqual(publicationDestinationFor("nuget"), {
    operation: "publish"
    , kind: "nuget"
    , endpoint: "https://api.nuget.org/v3/index.json"
    , credentialEnvironment: ["NUGET_API_KEY"]
  });
  assert.deepEqual(publicationDestinationFor("maven"), {
    operation: "publish"
    , kind: "maven"
    , endpoint: "https://central.sonatype.com/api/v1/publisher/"
    , credentialEnvironment: ["MAVEN_CENTRAL_PASSWORD", "MAVEN_CENTRAL_USERNAME"]
  });
  assert.deepEqual(publicationDestinationFor("rubygems"), {
    operation: "publish"
    , kind: "rubygems"
    , endpoint: "https://rubygems.org/"
    , credentialEnvironment: ["GEM_HOST_API_KEY"]
  });
  assert.deepEqual(publicationDestinationFor("wit-wasi"), {
    operation: "retain"
    , kind: "archive"
    , endpoint: null
    , credentialEnvironment: []
  });
  assert.equal(publicationCoordinateFor({ ecosystem: "nuget", name: "LeanBridge.Alpha", version: "0.0.0" }), "LeanBridge.Alpha@0.0.0");
  assert.equal(publicationCoordinateFor({ ecosystem: "maven", name: "org.leanbridge:lean-alpha", version: "0.0.0" }), "org.leanbridge:lean-alpha:0.0.0");
  assert.equal(publicationCoordinateFor({ ecosystem: "rubygems", name: "lean_bridge_alpha", version: "0.0.0" }), "lean_bridge_alpha@0.0.0");
});

const sha256 = async path => {
	const { createHash } = await import("node:crypto");
	return createHash("sha256").update(await readFile(path)).digest("hex");
};

test("release tree comparison identifies missing and changed artifacts", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-release-tree-"));
  try
{
    const left = join(root, "left");
    const right = join(root, "right");
    await Promise.all([mkdir(left), mkdir(right)]);
    await Promise.all([
      writeFile(join(left, "same.php"), "<?php\n")
      , writeFile(join(right, "same.php"), "<?php\n")
      , writeFile(join(left, "changed.c"), "left\n")
      , writeFile(join(right, "changed.c"), "right\n")
      , writeFile(join(left, "missing.md"), "left only\n")
    ]);
    const comparison = compareReleaseTrees(
      await collectReleaseTree(left),
      await collectReleaseTree(right),
    );
    assert.deepEqual(comparison.artifacts.map(artifact => artifact.path), ["same.php"]);
    assert.deepEqual(comparison.differences.map(artifact => artifact.path), ["changed.c", "missing.md"]);
} finally
{
    await rm(root, { recursive: true, force: true });
}
});

test("release path classification covers retained source and package artifacts", () => {
  assert.deepEqual(classifyReleasePath("composer/stubs/alpha.php"), ["php", "stub"]);
  assert.deepEqual(classifyReleasePath("metadata/sources/runtime.c"), ["c", "metadata"]);
  assert.deepEqual(classifyReleasePath("lib/alpha.so.wasm"), ["wasm"]);
  assert.deepEqual(classifyReleasePath("lib/php8.4-alpha.so"), ["extension"]);
  assert.deepEqual(classifyReleasePath("metadata/release-manifest.json"), ["manifest", "metadata"]);
  assert.deepEqual(classifyReleasePath("README.md"), ["documentation"]);
});

test("release inventory rejects an artifact hash mismatch", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-release-inventory-"));
  try
{
    await mkdir(join(root, "metadata"));
    await writeFile(join(root, "payload.php"), "<?php\n");
    const payloadHash = await sha256(join(root, "payload.php"));
    const release = {
      packageId: "fixture@0"
      , bindingIr: { semanticSha256: "1".repeat(64) }
      , artifacts: [{ path: "payload.php", bytes: 6, sha256: payloadHash }]
    };
    await writeFile(join(root, "metadata/release.json"), `${JSON.stringify(release)}\n`);
    const releaseHash = await sha256(join(root, "metadata/release.json"));
    await writeFile(join(root, "metadata/sha256.txt"), `${payloadHash}  payload.php\n${releaseHash}  metadata/release.json\n`);
    await writeFile(join(root, "payload.php"), "changed\n");
    await assert.rejects(
      verifyReleaseInventory({
        directory: root
        , releaseManifestPath: "metadata/release.json"
        , hashInventoryPath: "metadata/sha256.txt"
        , requiredCategories: ["php"]
      }),
      error => error.code === "release-artifact-hash-mismatch",
    );
} finally
{
    await rm(root, { recursive: true, force: true });
}
});

test("release inventory comparison reports modes and bounded text diagnostics", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-release-mode-"));
  try
{
    const left = join(root, "left");
    const right = join(root, "right");
    await Promise.all([mkdir(left), mkdir(right)]);
    await Promise.all([
      writeFile(join(left, "manifest.json"), `${JSON.stringify({ createdAt: "2026-08-09T00:00:00Z", value: 1 })}\n`, { mode: 0o644 })
      , writeFile(join(right, "manifest.json"), `${JSON.stringify({ createdAt: "2026-08-10T00:00:00Z", value: 1 })}\n`, { mode: 0o644 })
      , writeFile(join(left, "runner.sh"), "exit 0\n", { mode: 0o644 })
      , writeFile(join(right, "runner.sh"), "exit 0\n", { mode: 0o755 })
      , writeFile(join(left, "ordered.json"), "{\"b\":1,\"a\":2}\n")
      , writeFile(join(right, "ordered.json"), "{\"a\":2,\"b\":1}\n")
      , writeFile(join(left, "diagnostic.txt"), "LANG=en_US build=123e4567-e89b-12d3-a456-426614174000 /tmp/a https://example.invalid/latest\n")
      , writeFile(join(right, "diagnostic.txt"), "LANG=C build=123e4567-e89b-12d3-a456-426614174001 /workspace/b https://example.invalid/main\n")
      , writeFile(join(left, "package.tgz"), Buffer.from([1, 2, 3]))
      , writeFile(join(right, "package.tgz"), Buffer.from([1, 2, 4]))
      , writeFile(join(left, "module.wasm"), Buffer.from([0, 97, 115, 109, 1]))
      , writeFile(join(right, "module.wasm"), Buffer.from([0, 97, 115, 109, 2]))
    ]);
    const comparison = compareReleaseInventories(
      await collectReleaseInventory(left),
      await collectReleaseInventory(right),
      { previewBytes: 80 },
    );
    assert.deepEqual(comparison.differences.map(item => [item.path, item.kind]), [
      ["diagnostic.txt", "content"]
      , ["manifest.json", "content"]
      , ["module.wasm", "content"]
      , ["ordered.json", "content"]
      , ["package.tgz", "content"]
      , ["runner.sh", "mode"]
    ]);
    const byPath = new Map(comparison.differences.map(item => [item.path, item]));
    assert.deepEqual(byPath.get("diagnostic.txt").likelyEntropyCategories, [
      "absolute-path"
      , "locale-or-timezone"
      , "possibly-unpinned-input"
      , "random-identifier"
    ]);
    assert.equal(byPath.get("manifest.json").preview.kind, "json");
    assert.deepEqual(byPath.get("manifest.json").likelyEntropyCategories, ["timestamp"]);
    assert.deepEqual(byPath.get("ordered.json").likelyEntropyCategories, ["serialization-order"]);
    assert.deepEqual(byPath.get("package.tgz").likelyEntropyCategories, ["archive-or-compression-metadata"]);
    assert.deepEqual(byPath.get("module.wasm").likelyEntropyCategories, ["compiler-build-id-or-toolchain"]);
} finally
{
    await rm(root, { recursive: true, force: true });
}
});

test("source preparation creates two isolated sparse checkouts sharing one complete object store", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-clean-source-"));
  const repository = join(root, "repository");
  const scratch = join(root, "scratch");
  try
{
    await Promise.all([mkdir(repository), mkdir(scratch)]);
    await Promise.all([
      writeFile(join(repository, "flake.lock"), "{}\n")
      , writeFile(join(repository, "Main.lean"), "def answer := 42\n")
      , mkdir(join(repository, "docs", "evidence"), { recursive: true })
    ]);
    await writeFile(join(repository, "docs", "evidence", "retained.json"), "{}\n");
    await execute("git", ["init", "--quiet"], { cwd: repository });
    await execute("git", ["add", "."], { cwd: repository });
    await execute("git", [
      "-c", "user.name=Lean Bridge"
      , "-c", "user.email=bridge@example.invalid"
      , "commit", "--quiet", "-m", "fixture"
    ], { cwd: repository });
    const prepared = await prepareCleanGitSources({ projectRoot: repository, scratchRoot: scratch });
    assert.equal(prepared.roots.length, 2);
    assert.notEqual(prepared.roots[0], prepared.roots[1]);
    assert.match(prepared.source.revision, /^[0-9a-f]{40}$/);
    assert.equal((await execute("git", ["status", "--porcelain"], { cwd: prepared.roots[0] })).stdout, "");
    await assert.rejects(readFile(join(prepared.roots[0], "docs", "evidence", "retained.json")), error => error.code === "ENOENT");
    for(const source of prepared.roots)
    {
      const alternate = (await readFile(join(source, ".git", "objects", "info", "alternates"), "utf8")).trim();
      assert.notEqual(alternate, "");
      assert.equal((await execute("git", ["rev-parse", "HEAD"], { cwd: source })).stdout.trim(), prepared.source.revision);
    }

    await writeFile(join(repository, "Main.lean"), "def answer := 43\n");
    await assert.rejects(
      prepareCleanGitSources({ projectRoot: repository, scratchRoot: join(root, "dirty-scratch") }),
      error => error.code === "source-tree-dirty",
    );
} finally
{
    await rm(root, { recursive: true, force: true });
}
});

test("source preparation rejects a shallow repository before sharing objects", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-shallow-source-"));
  const origin = join(root, "origin");
  const repository = join(root, "repository");
  try
  {
    await mkdir(origin);
    await Promise.all([
      writeFile(join(origin, "flake.lock"), "{}\n")
      , writeFile(join(origin, "Main.lean"), "def answer := 42\n")
    ]);
    await execute("git", ["init", "--quiet"], { cwd: origin });
    await execute("git", ["add", "."], { cwd: origin });
    await execute("git", ["-c", "user.name=Lean Bridge", "-c", "user.email=bridge@example.invalid", "commit", "--quiet", "-m", "fixture"], { cwd: origin });
    await execute("git", ["clone", "--quiet", "--depth=1", `file://${origin}`, repository]);
    await assert.rejects(
      prepareCleanGitSources({ projectRoot: repository, scratchRoot: join(root, "scratch") })
      , error => error instanceof ReproducibilityGateError && error.code === "shallow-source-repository"
    );
  } finally
  {
    await rm(root, { recursive: true, force: true });
  }
});

test("source preparation accepts a blob-filtered complete commit graph", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-filtered-source-"));
  const origin = join(root, "origin");
  const repository = join(root, "repository");
  const scratch = join(root, "scratch");
  try
  {
    await mkdir(origin);
    await execute("git", ["init", "--quiet"], { cwd: origin });
    await execute("git", ["config", "user.name", "Lean Bridge"], { cwd: origin });
    await execute("git", ["config", "user.email", "bridge@example.invalid"], { cwd: origin });
    await execute("git", ["config", "uploadpack.allowFilter", "true"], { cwd: origin });
    await Promise.all([
      writeFile(join(origin, "flake.lock"), "{}\n")
      , writeFile(join(origin, "historical.txt"), "historic-only\n")
    ]);
    await execute("git", ["add", "."], { cwd: origin });
    await execute("git", ["commit", "--quiet", "-m", "history"], { cwd: origin });
    const historicalBlob = (await execute("git", ["rev-parse", "HEAD:historical.txt"], { cwd: origin })).stdout.trim();
    await execute("git", ["rm", "--quiet", "historical.txt"], { cwd: origin });
    await mkdir(join(origin, "docs", "evidence"), { recursive: true });
    await Promise.all([
      writeFile(join(origin, "Main.lean"), "def answer := 42\n")
      , writeFile(join(origin, "docs", "evidence", "current.txt"), "retained evidence\n")
    ]);
    await execute("git", ["add", "."], { cwd: origin });
    await execute("git", ["commit", "--quiet", "-m", "current"], { cwd: origin });
    await execute("git", ["clone", "--quiet", "--filter=blob:none", "--no-checkout", `file://${origin}`, repository]);
    await execute("git", ["sparse-checkout", "set", "--no-cone", "/*", "!/docs/evidence/"], { cwd: repository });
    await execute("git", ["checkout", "--quiet", "HEAD"], { cwd: repository });
    assert.equal((await execute("git", ["rev-parse", "--is-shallow-repository"], { cwd: repository })).stdout.trim(), "false");
    await assert.rejects(readFile(join(repository, "docs", "evidence", "current.txt")), error => error.code === "ENOENT");
    await assert.rejects(execute("git", ["cat-file", "-e", historicalBlob], {
      cwd: repository
      , env: { ...process.env, GIT_NO_LAZY_FETCH: "1" }
    }));
    await rm(origin, { recursive: true, force: true });
    await mkdir(scratch);
    const prepared = await prepareCleanGitSources({
      projectRoot: repository
      , scratchRoot: scratch
    });
    assert.equal(prepared.roots.length, 2);
    assert.equal((await execute("git", ["status", "--porcelain"], { cwd: prepared.roots[0] })).stdout, "");
  } finally
  {
    await rm(root, { recursive: true, force: true });
  }
});

test("both release gates use storage-safe Git object reuse for their source lifetimes", async () => {
  const sources = await Promise.all([
    readFile("src/release/reproducibility-gate.mjs", "utf8")
    , readFile("src/release/component-reproducibility-gate.mjs", "utf8")
  ]);
  for(const source of sources) assert.doesNotMatch(source, /--no-local|--no-hardlinks/u);
  assert.match(sources[0], /args: \["clone", "--quiet", "--shared", "--no-checkout"/u);
  assert.match(sources[0], /rev-parse", "--is-shallow-repository"/u);
  assert.match(sources[0], /"sparse-checkout", "set", "--no-cone", "\/\*", "!\/docs\/evidence\/"/u);
  assert.match(sources[1], /args: \["clone", "--quiet", "--shared", "--dissociate", "--no-checkout"/u);
  assert.doesNotMatch(sources[1], /"objects", "info", "alternates"|--is-shallow-repository/u);
});

test("gate failures preserve bounded source-preparation command diagnostics", async () => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-source-diagnostic-"));
  const output = join(root, "gate");
  try
  {
    await assert.rejects(runReproducibilityGate({
      projectRoot: process.cwd()
      , outputRoot: output
      , sourcePreparer: async () => {
        throw new ReproducibilityGateError("build-command-failed", "git exited with status 128", {
          details: {
            command: "git"
            , args: ["clone", "--shared"]
            , exitCode: 128
            , signal: null
            , stderr: "fatal: fixture failure\n"
            , stdout: ""
          }
        });
      }
    }), error => {
      assert.equal(error.code, "build-command-failed");
      assert.equal(error.details.cause.stderr, "fatal: fixture failure\n");
      return true;
    });
    const report = JSON.parse(await readFile(join(output, "evidence", "reproducibility.json"), "utf8"));
    assert.deepEqual(Object.keys(report.failure).sort(), ["code", "hint", "message"]);
  } finally
  {
    await rm(root, { recursive: true, force: true });
  }
});

const createCoreFixture = async root => {
	await Promise.all([
		mkdir(join(root, "audit"), { recursive: true })
		, mkdir(join(root, "lazy"), { recursive: true })
	]);
	const emptyWasm = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
	await Promise.all([
		writeFile(join(root, "audit/artifact-manifest.json"), `${JSON.stringify({
			schemaVersion: 1
			, graphId: "poc/lean-link-spike@1"
		})}\n`)
		, writeFile(join(root, "lazy/main.mjs"), "export default async () => ({ fixture: true });\n")
		, writeFile(join(root, "lazy/main.wasm"), emptyWasm)
		, writeFile(join(root, "lazy/alpha.so.wasm"), emptyWasm)
		, writeFile(join(root, "lazy/beta.so.wasm"), emptyWasm)
		, writeFile(join(root, "lazy/gamma.so.wasm"), emptyWasm)
	]);
	return root;
};

const fixtureGate = async ({ outputRoot, mutateSecond = null, inspectIsolation = false, readOnlySecondBuild = false }) => {
	const revision = "1".repeat(40);
	const flakeLockSha256 = createHash("sha256").update(await readFile("flake.lock")).digest("hex");
	const coreRoot = await createCoreFixture(join(outputRoot, "..", "core-fixture"));
	let buildNumber = 0;
	const seen = [];
	const build = async ({ projectRoot, engineRoot, outputRoot: buildRoot, environment }) => {
		assert.equal(engineRoot, projectRoot);
		buildNumber += 1;
		seen.push({ projectRoot, buildRoot, store: environment.LEAN_BRIDGE_NIX_STORE });
		if(inspectIsolation && buildNumber === 1)
		{
			await mkdir(environment.LEAN_BRIDGE_NIX_STORE);
			await writeFile(join(environment.LEAN_BRIDGE_NIX_STORE, "first-build-marker"), "first\n");
		}
		if(inspectIsolation && buildNumber === 2)
		{
			assert.notEqual(seen[0].projectRoot, projectRoot);
			assert.notEqual(seen[0].buildRoot, buildRoot);
			assert.notEqual(seen[0].store, environment.LEAN_BRIDGE_NIX_STORE);
			await assert.rejects(access(join(projectRoot, "first-source-marker"), constants.F_OK), error => error.code === "ENOENT");
			await assert.rejects(access(join(environment.LEAN_BRIDGE_NIX_STORE, "first-build-marker"), constants.F_OK), error => error.code === "ENOENT");
		}
		await buildUniversalReleaseBundle({
			projectRoot: process.cwd()
			, coreRoot
			, outputRoot: join(buildRoot, "bundle")
			, revision
			, sourceDateEpoch: 1786261809
			, builder: "reproducibility-test-double"
		});
		await rehearseRelease({
			bundleRoot: join(buildRoot, "bundle")
			, outputRoot: join(buildRoot, "packages")
		});
		await writeFile(join(buildRoot, "build-report.json"), canonicalJson({
			schemaVersion: 1
			, backend: "docker-nix"
			, builder: "test-double"
			, bundleStorePath: `/nix/store/build-${buildNumber}`
			, packagesStorePath: `/nix/store/packages-${buildNumber}`
			, bundlePath: "bundle"
			, packagesPath: "packages"
			, flakeOutputs: ["universal-release-bundle", "release-rehearsal"]
			, sourceReadOnly: true
			, componentBinariesRebuiltByProjection: false
		}));
		if(buildNumber === 2 && mutateSecond !== null) await mutateSecond(buildRoot);
		if(buildNumber === 2 && readOnlySecondBuild) await chmod(join(buildRoot, "packages", "packages"), 0o555);
		const publication = JSON.parse(await readFile(join(buildRoot, "packages", "publication-index.json"), "utf8"));
		return {
			backend: "docker"
			, backendVersion: "24.0.9"
			, builderDefinitionSha256: "a".repeat(64)
			, bundle: { coreArtifactSetSha256: publication.bundle.coreArtifactSetSha256 }
		};
	};
	let tick = Date.parse("2026-08-09T00:00:00Z");
	return runReproducibilityGate({
		projectRoot: process.cwd()
		, outputRoot
		, build
		, sourcePreparer: async ({ scratchRoot }) => {
			if(!inspectIsolation) return {
				roots: [process.cwd(), process.cwd()]
				, source: {
					repository: "https://github.com/seanmorris/lean-bridge"
					, projectPath: "."
					, revision
					, tree: "2".repeat(40)
					, flakeLockSha256
				}
			};
			const roots = [join(scratchRoot, "fixture-source-a"), join(scratchRoot, "fixture-source-b")];
			await Promise.all(roots.map(root => mkdir(root)));
			await writeFile(join(roots[0], "first-source-marker"), "first\n");
			return {
				roots
				, source: {
					repository: "https://github.com/seanmorris/lean-bridge"
					, projectPath: "."
					, revision
					, tree: "2".repeat(40)
					, flakeLockSha256
				}
			};
		}
		, analyze: async () => ({
			bindingIr: { semanticSha256: "9".repeat(64) }
			, adapterHints: []
		})
		, now: () => {
			tick += 10;
			return tick;
		}
	});
};

test("universal release analysis selects only the graph-pinned Alpha before building", async t => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-release-analysis-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const spike = "poc/lean-link-spike";
	const lock = `${spike}/graph-lock.json`;
	const alpha = `${spike}/bindings/alpha.binding-ir.json`;
	await mkdir(join(root, spike, "bindings"), { recursive: true });
	for(const path of ["lean-toolchain", "package.json", lock, alpha])
		await writeFile(join(root, path), await readFile(path));
	await writeFile(join(root, "unrelated.binding-ir.json"), "not a selected contract");
	let calls = 0;
	const check = output => runReproducibilityGate({
		projectRoot: root, outputRoot: join(root, output)
		, sourcePreparer: async () => ({
			roots: [root, root]
			, source: {
				repository: "https://github.com/seanmorris/lean-bridge"
				, projectPath: "."
				, revision: "1".repeat(40), tree: "2".repeat(40)
				, flakeLockSha256: "3".repeat(64)
			}
		})
		, build: async () => {
			calls++;
			throw Object.assign(new Error("Reached build A"), { code: "build-probe" });
		}
	});
	await assert.rejects(check("valid"), { code: "build-probe" });
	const graph = JSON.parse(await readFile(lock));
	graph.libraries[0].bindingIr.semanticSha256 = "0".repeat(64);
	await writeFile(join(root, lock), canonicalJson(graph));
	await assert.rejects(check("tampered"), { code: "universal-fixture-binding-ir-mismatch" });
	assert.equal(calls, 1);
});

test("build B cannot inherit build A source, output, or writable store markers", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-release-isolation-"));
  try
{
    const result = await fixtureGate({ outputRoot: join(scratch, "gate"), inspectIsolation: true });
    assert.equal(result.result, "passed");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("read-only build directories do not override a successful reproducibility result during cleanup", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-release-read-only-cleanup-"));
  try
{
    const result = await fixtureGate({ outputRoot: join(scratch, "gate"), readOnlySecondBuild: true });
    assert.equal(result.result, "passed");
    assert.deepEqual((await readdir(scratch)).filter(name => name.startsWith(".lean-bridge-repro-")), []);
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("manual handoffs select only distinct supported targets at one full revision", async () => {
  const workflow = await readFile(".github/workflows/reproducible-release.yml", "utf8");
  const selection = workflow.split("\n  select-examples:\n")[1].split("\n  example-handoffs:\n")[0];
  assert.match(selection, /if: github\.event_name == 'workflow_dispatch' && /u);
  const script = selection.split("<<'JS'\n")[1].split("\n          JS")[0];
  const scratch = await mkdtemp(join(tmpdir(), "bridge-example-selection-"));
  try
  {
    const revision = "a".repeat(40);
    const output = join(scratch, "outputs");
    const select = (targets, sha = revision) => execute(process.execPath, ["--input-type=module", "-e", script], {
      env: { REQUESTED: targets, REVISION: sha, GITHUB_OUTPUT: output }
    });
    for(const invalid of ["", "c,", "unknown", "c, c", "all,c", "npm\nrevision=fake"])
      await assert.rejects(select(invalid), /Choose package targets|Duplicate target/u);
    await assert.rejects(select("c", "master"), /full candidate commit/u);
    await assert.rejects(access(output), { code: "ENOENT" });
    await select("cpp, c");
    await select("all");
    const all = ["npm", "php-wasm", "c", "cpp", "cargo", "pypi", "maven", "nuget", "rubygems", "php-native", "cpan", "wit-wasi"];
    assert.equal(await readFile(output, "utf8"),
      `revision=${revision}\ntargets=["cpp","c"]\nrevision=${revision}\ntargets=${JSON.stringify(all)}\n`);
  }
  finally
  {
    await rm(scratch, { recursive: true, force: true });
  }
});

test("manual Wasm handoffs export the prepared runtime or compiler inputs before both builds", async () => {
  const workflow = await readFile(".github/workflows/reproducible-release.yml", "utf8");
  const setup = workflow.split("\n  example-handoffs:\n")[1].split("\n        id: pairs\n")[0];
  const scratch = await mkdtemp(join(tmpdir(), "bridge-example-inputs-"));
  try
  {
    for(const [target, variable, dir, names] of [
      ["npm", "LEAN_BRIDGE_RUNTIME_ROOT", "build/lean-link-spike/lazy", ["main.mjs", "main.wasm"]]
      , ["php-wasm", "LEAN_BRIDGE_PHP_INPUTS", "build/example-compiler/php-wasm-compiler-inputs", ["php-wasm-compiler-inputs.json"]]
    ]) {
      const step = setup.split("\n      - ").find(part => part.includes(variable + "="));
      assert.ok(step.includes("if: matrix.target == '" + target + "'"));
      const check = step.slice(step.indexOf(target === "npm" ? "test -s" : "inputs="));
      const output = join(scratch, target + "-env");
      const run = () => execute("bash", ["-eo", "pipefail", "-c", check], {
        cwd: scratch, env: { GITHUB_ENV: output }
      });
      await mkdir(join(scratch, dir), { recursive: true });
      for(const name of names)
      {
        await assert.rejects(run());
        await assert.rejects(access(output), { code: "ENOENT" });
        await writeFile(join(scratch, dir, name), "prepared");
      }
      await run();
      assert.equal(await readFile(output, "utf8"), variable + "=" + join(scratch, dir) + "\n");
    }
  }
  finally
  {
    await rm(scratch, { recursive: true, force: true });
  }
});

test("example archive requires all eight handoffs and restores exact modes and bytes", async () => {
  const workflow = await readFile(".github/workflows/reproducible-release.yml", "utf8");
  const pack = workflow.split("Preserve modes and store duplicate runtimes once\n        run: |\n")[1]
    .split("\n      - name:")[0];
  const scratch = await mkdtemp(join(tmpdir(), "bridge-example-pack-"));
  try
  {
    const root = join(scratch, "build/gates/c");
    const revision = "f".repeat(40);
    const archive = join(scratch, "build/examples-c-" + revision + ".tar.gz");
    const run = () => execute("bash", ["-eo", "pipefail", "-c", pack], {
      cwd: scratch
      , env: { PATH: process.env.PATH, TARGET: "c", REVISION: revision }
    });
    for(const route of ["ordinary", "reviewed"])
    {
      for(const name of ["intervals", "callbacksubtypes", "borrow", "transfer"])
      {
        const base = join(root, route, name);
        const input = join(root, "inputs", route, name);
        await mkdir(input, { recursive: true });
        await writeFile(join(input, "Source.lean"), route + name);
        await mkdir(join(base, "release"), { recursive: true });
        await writeFile(join(base, "release/libleanshared.so"), name === "borrow" ? "different" : "identical", { mode: 0o444 });
        await writeFile(join(base, "release/tool"), name, { mode: 0o755 });
        await mkdir(join(base, "evidence"));
        if(route === "reviewed" && name === "transfer") await assert.rejects(run());
        await writeFile(join(base, "evidence/reproducibility.json"), "{}");
      }
    }
    await assert.rejects(access(archive), { code: "ENOENT" });
    const expected = await collectReleaseInventory(root);
    await mkdir(join(root, "engine"));
    await writeFile(join(root, "engine/excluded"), "compiler");
    await run();
    const restored = join(scratch, "c");
    await mkdir(restored);
    await execute("tar", ["-xpf", archive, "-C", restored, "--strip-components=1"]);
    assert.deepEqual(await collectReleaseInventory(restored), expected);
    const runtime = "ordinary/intervals/release/libleanshared.so";
    assert.equal((await stat(join(restored, runtime))).nlink, 6);
    assert.equal((await stat(join(root, runtime))).nlink, 1);
  }
  finally
  {
    await rm(scratch, { recursive: true, force: true });
  }
});

test("both release jobs exclude retained evidence before downloading the direct artifact", async () => {
  const workflow = await readFile(".github/workflows/reproducible-release.yml", "utf8");
  const checkouts = [...workflow.matchAll(
    /^ {6}- name: (?<name>[^\n]+)\n {8}uses: actions\/checkout@v6\n {8}with:\n(?<options>(?: {10}.*\n)+)/gmu
  )].map(match => ({ name: match.groups.name, options: match.groups.options }));
  assert.deepEqual(checkouts.map(checkout => checkout.name), [
    "Check out the exact candidate"
    , "Check out authorization verifier"
  ]);
  assert.match(checkouts[0].options, /fetch-depth: 0\n/u);
  for(const checkout of checkouts)
  {
    assert.match(checkout.options, /filter: blob:none\n/u, checkout.name);
    assert.match(checkout.options,
      /sparse-checkout: \|\n\s+\/\*\n\s+!\/docs\/evidence\/\n\s+sparse-checkout-cone-mode: false\n/u,
      checkout.name);
    assert.match(checkout.options, /persist-credentials: false\n/u, checkout.name);
  }
  assert.match(workflow, /path: build\/reproducibility-gate\.tar\n\s+archive: false/);
  assert.match(workflow, /uses: actions\/download-artifact@v8\n\s+with:\n\s+name: reproducibility-gate\.tar\n\s+path: build/);
  assert.doesNotMatch(workflow, /name: reproducibility-gate-\$\{\{ github\.sha \}\}/);
});

test("two clean candidate builds produce one content-addressed release authorization", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-release-authorization-"));
  const output = join(scratch, "gate");
  try
{
    const result = await fixtureGate({ outputRoot: output });
    assert.equal(result.result, "passed");
    assert.equal(result.externalRegistryWrites, false);
    const report = JSON.parse(await readFile(result.report, "utf8"));
    assert.equal(report.builds.length, 2);
    assert.equal(report.differences.length, 0);
    assert.ok(report.artifacts.some(item => item.path === "bundle/canonical-package.json"));
    assert.ok(report.artifacts.some(item => item.path === "packages/publication-index.json"));
    const verified = await verifyReleaseAuthorization({
      authorizationRoot: output
      , candidateRoot: join(output, "release")
    });
    assert.equal(verified.status, "authorized");
    assert.equal(verified.candidate.id, result.candidate.id);

    await writeFile(join(output, "release", "packages", "publication-index.json"), "{}\n");
    await assert.rejects(
      verifyReleaseAuthorization({ authorizationRoot: output, candidateRoot: join(output, "release") }),
      error => error.code === "authorized-candidate-drift",
    );
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("dry run derives one credential-free manifest that execute mode can verify", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-publish-manifest-"));
  const output = join(scratch, "gate");
  try
{
    await fixtureGate({ outputRoot: output });
    const written = await writePublishManifest({ gateRoot: output, requestedTargets: ["npm"] });
    assert.equal(written.path, join(output, "publish-manifest.json"));
    assert.match(written.manifestSha256, /^[0-9a-f]{64}$/);
    assert.equal(written.manifest.mode, "authorized-no-publish");
    assert.deepEqual(written.manifest.selection, {
      allTargets: false
      , requested: ["npm"]
      , plannedEcosystems: ["npm"]
    });
    assert.equal(written.manifest.policy.networkAccessPerformed, false);
    assert.equal(written.manifest.policy.externalRegistryWritesPerformed, false);
    assert.equal(written.manifest.policy.credentialsRead, false);
    assert.deepEqual(written.manifest.targets.map(item => [
      item.order
      , item.ecosystem
      , item.operation
      , item.destination.kind
      , item.credentialEnvironment
    ]), [[1, "npm", "publish", "npm", ["NPM_TOKEN"]]]);
    assert.match(written.manifest.targets[0].idempotencyKey, /^[0-9a-f]{64}$/);
    assert.equal("credentials" in written.manifest.targets[0], false);

    const verified = await verifyPublishManifest({
      manifestPath: written.path
      , requestedTargets: ["npm"]
    });
    assert.equal(verified.manifestSha256, written.manifestSha256);
    assert.equal(verified.authorization.candidate.id, written.manifest.authorization.candidateId);
    assert.equal(verified.authorizationDocument.candidate.id, written.manifest.authorization.candidateId);
    assert.equal(verified.authorizationDocument.evidence.attestationSha256.length, 64);
    const keys = generateKeyPairSync("ed25519");
    const signerPolicy = createPublicationSignerPolicy({
      identity: "https://example.test/reproducibility-release-signer"
      , publicKeyPem: keys.publicKey.export({ type: "spki", format: "pem" }).toString()
    });
    const signed = await authorizePublication({
      verified
      , policy: signerPolicy
      , signer: {
        kind: "test-ed25519"
        , keyId: signerPolicy.signers[0].keyId
        , sign: bytes => sign(null, bytes, keys.privateKey)
      }
    });
    assert.equal(signed.statement.predicate.authorization.candidate.id, written.manifest.authorization.candidateId);
    assert.equal(signed.statement.predicate.publication.targets[0].ecosystem, "npm");
    assert.ok(signed.statement.predicate.assuranceArtifacts.sbom.length > 0);
    assert.ok(signed.statement.predicate.assuranceArtifacts.provenance.length > 0);
    assert.equal(verifyPublicationAttestation({
      policy: signerPolicy
      , envelope: signed.envelope
      , verified
    }).status, "verified");

    await assert.rejects(
      verifyPublishManifest({ manifestPath: written.path, requestedTargets: ["cargo"] }),
      error => error.code === "publish-selection-drift",
    );
    await assert.rejects(
      writePublishManifest({ gateRoot: output, requestedTargets: ["npm"] }),
      error => error.code === "publish-manifest-exists",
    );

    await writeFile(written.path, `${await readFile(written.path, "utf8")}\n`);
    await assert.rejects(
      verifyPublishManifest({ manifestPath: written.path }),
      error => error.code === "publish-manifest-hash-drift",
    );
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("one generated byte difference blocks authorization and retains both reports", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-release-failure-"));
  const output = join(scratch, "gate");
  try
{
    await assert.rejects(
      fixtureGate({
        outputRoot: output
        , mutateSecond: buildRoot => writeFile(join(buildRoot, "packages", "entropy.txt"), "2026-08-10T00:00:00Z /tmp/build-b\n")
      }),
      error => error instanceof ReproducibilityGateError && error.code === "release-not-reproducible",
    );
    const report = JSON.parse(await readFile(join(output, "evidence", "reproducibility.json"), "utf8"));
    assert.equal(report.result, "failed");
    assert.equal(report.differences[0].path, "packages/entropy.txt");
    assert.equal(report.failure.code, "release-not-reproducible");
    assert.match(await readFile(join(output, "evidence", "reproducibility.md"), "utf8"), /No release candidate was authorized|Result: \*\*failed\*\*/);
    await assert.rejects(readFile(join(output, "release-authorization.json")), error => error.code === "ENOENT");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("reproducibility, authorization, and publish manifest schemas close every published field", async () => {
  const [report, authorization, manifest] = await Promise.all([
    readFile("schema/reproducibility-report.schema.json", "utf8").then(JSON.parse)
    , readFile("schema/release-authorization.schema.json", "utf8").then(JSON.parse)
    , readFile("schema/publish-manifest.schema.json", "utf8").then(JSON.parse)
  ]);
  assert.equal(report.additionalProperties, false);
  assert.equal(report.$defs.artifact.additionalProperties, false);
  assert.equal(report.$defs.difference.additionalProperties, false);
  assert.equal(authorization.additionalProperties, false);
  assert.equal(authorization.properties.evidence.additionalProperties, false);
  assert.equal(manifest.additionalProperties, false);
  assert.equal(manifest.properties.authorization.additionalProperties, false);
  assert.equal(manifest.$defs.target.additionalProperties, false);
});

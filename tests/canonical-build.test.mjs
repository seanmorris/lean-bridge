/**
 * Tests the canonical build behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { constants } from "node:fs";
import { access, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { basename, dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import "./helpers/process-failure-diagnostics-tests.mjs";
import "./helpers/canonical-fixture-plan-tests.mjs";
import "./helpers/engine-images-tests.mjs";

import {
	buildCanonicalProject,
	builderTransport,
	CanonicalBuildError,
	detectBuildBackend,
	processBuildRunner,
	readBuilderManifest,
	resolveBuildPolicy,
	resolveDockerGitMounts,
	buildRouteCapabilities,
	selectsNpmEffects,
} from "../src/build/canonical-build.mjs";
import { executeComponentEngineRequest } from "../src/build/component-engine.mjs";
import { buildNativeProject } from "../src/build/native-project.mjs";
import { phpWasmToolchain } from "../src/build/php-wasm-copied-component.mjs";
import { verifyLeanInitArchive } from "../src/build/lean-init-sources.mjs";
import { decodeComponentEngineFailure } from "../src/build/component-engine-failure.mjs";
import { phpWasmCopiedCompilerFiles, phpWasmCopiedPins } from "../src/build/php-wasm-copied-artifacts.mjs";
import { cpanXsPerls } from "../src/build/cpan-projection.mjs";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { combinedMemberProvenance } from "../src/build/multi-profile-project.mjs";
import { lakeWorkspaceFixture, saveLakeFile } from "./helpers/lake-workspace.mjs";
import { createDeterministicTarGzFromFiles } from "../src/release/deterministic-archive.mjs";
import { prepareLakeDependencySnapshot, writeLakeDependencySnapshot } from "../src/build/lake-dependency-snapshot.mjs";
import { rehearseRelease } from "../src/release/release-rehearsal.mjs";
import { buildUniversalReleaseBundle } from "../src/release/universal-release-bundle.mjs";

const unavailable = command => {
	const error = new Error(`${command} is unavailable`);
	error.code = "ENOENT";
	return error;
};

const reviewedBuilderRuntimeConfig = JSON.stringify({
	Cmd: ["build"]
	, Entrypoint: ["/usr/local/bin/lean-bridge-builder"]
	, Env: [
		"PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin"
		, "LANG=C.UTF-8"
		, "LC_ALL=C.UTF-8"
		, "TZ=UTC"
		, "SSL_CERT_FILE=/nix/var/nix/profiles/default/etc/ssl/certs/ca-bundle.crt"
		, "GIT_SSL_CAINFO=/nix/var/nix/profiles/default/etc/ssl/certs/ca-bundle.crt"
		, "NIX_SSL_CERT_FILE=/nix/var/nix/profiles/default/etc/ssl/certs/ca-bundle.crt"
	]
	, WorkingDir: "/workspace"
});

test("backend selection prefers Docker, falls back to Nix, and honors explicit policy", async () => {
  const both = {
    capture: async ({ command }) => ({ code: 0, stdout: command === "docker" ? "24.0.9\n" : "nix (Nix) 2.24.11\n", stderr: "" })
  };
  assert.equal((await detectBuildBackend({ runner: both, environment: {} })).backend, "docker");
  assert.equal((await detectBuildBackend({ runner: both, environment: { LEAN_BRIDGE_BUILD_BACKEND: "nix" } })).backend, "nix");

  const nixOnly = {
    capture: async ({ command }) => {
      if(command === "docker") throw unavailable(command);
      return { code: 0, stdout: "nix (Nix) 2.24.11\n", stderr: "" };
    }
  };
  assert.equal((await detectBuildBackend({ runner: nixOnly, environment: {} })).backend, "nix");
  await assert.rejects(
    detectBuildBackend({ runner: nixOnly, environment: { LEAN_BRIDGE_BUILD_BACKEND: "docker" } }),
    error => error instanceof CanonicalBuildError && error.code === "docker-unavailable" && /set LEAN_BRIDGE_BUILD_BACKEND=nix/.test(error.hint),
  );
  await assert.rejects(
    detectBuildBackend({ runner: both, environment: { LEAN_BRIDGE_BUILD_BACKEND: "podman" } }),
    error => error.code === "invalid-build-backend",
  );
});

test("backend detection covers every combination of available tools and requests", async () => {
  const probed = [];
  const tools = installed => ({
    capture: async ({ command }) => {
      probed.push(command);
      if(!installed.includes(command)) throw unavailable(command);
      return { code: 0, stdout: command === "docker" ? "24.0.9\n" : "nix (Nix) 2.24.11\n", stderr: "" };
    }
  });
  const linux = "linux/x64";
  // Available tools, then the outcome for auto, docker, and nix: a backend or a refusal code.
  const table = [
    [["docker", "nix"], ["docker", "docker", "nix"]]
    , [["docker"], ["docker", "docker", "nix-unavailable"]]
    , [["nix"], ["nix", "docker-unavailable", "nix"]]
    , [[], ["build-tools-unavailable", "docker-unavailable", "nix-unavailable"]]
  ];
  for(const [installed, outcomes] of table)
  {
    for(const [index, requested] of ["auto", "docker", "nix"].entries())
    {
      const label = `${installed.join("+") || "neither"} with ${requested}`;
      const selection = detectBuildBackend({ runner: tools(installed), environment: { LEAN_BRIDGE_BUILD_BACKEND: requested }, platform: linux });
      if(["docker", "nix"].includes(outcomes[index]))
        assert.equal((await selection).backend, outcomes[index], label);
      else
        await assert.rejects(selection, error => error instanceof CanonicalBuildError && error.code === outcomes[index] && Boolean(error.hint), label);
    }
  }
  // With neither, auto gives one remedy that names both ways to proceed.
  await assert.rejects(detectBuildBackend({ runner: tools([]), environment: {}, platform: linux })
    , error => error.code === "build-tools-unavailable" && /Install and start Docker, or install Nix/.test(error.hint));
  // Off x86-64 Linux, auto never selects Nix, and an explicit nix request stops before probing.
  const mac = "darwin/arm64";
  await assert.rejects(detectBuildBackend({ runner: tools(["nix"]), environment: {}, platform: mac })
    , error => error.code === "build-tools-unavailable" && /only on x86-64 Linux/.test(error.hint));
  assert.equal((await detectBuildBackend({ runner: tools(["docker", "nix"]), environment: {}, platform: mac })).backend, "docker");
  probed.length = 0;
  for(const requested of ["podman", "host"])
    await assert.rejects(detectBuildBackend({ runner: tools(["docker", "nix"]), environment: { LEAN_BRIDGE_BUILD_BACKEND: requested }, platform: linux }));
  await assert.rejects(detectBuildBackend({ runner: tools(["docker", "nix"]), environment: { LEAN_BRIDGE_BUILD_BACKEND: "nix" }, platform: mac })
    , error => error.code === "nix-system-unsupported");
  assert.deepEqual(probed, [], "a refused setting probes nothing");
});

test("Docker mounts the complete shared Git alternate-object closure read-only", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-docker-git-"));
  const source = join(scratch, "source");
  const first = join(scratch, "first-objects");
  const second = join(scratch, "second-objects");
  try
{
    await Promise.all([
      mkdir(join(source, ".git", "objects", "info"), { recursive: true })
      , mkdir(join(first, "info"), { recursive: true })
      , mkdir(second, { recursive: true })
    ]);
    await Promise.all([
      writeFile(join(source, ".git", "objects", "info", "alternates")
        , `${first}\n`)
      , writeFile(join(first, "info", "alternates"), "../second-objects\n")
    ]);
    assert.deepEqual(await resolveDockerGitMounts(source), [
      { source: first, target: first }
      , { source: second, target: second }
    ]);

    await rm(second, { recursive: true, force: true });
    await assert.rejects(resolveDockerGitMounts(source), error =>
      error instanceof CanonicalBuildError
      && error.code === "missing-docker-git-object-store");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("missing build tools stop before creating the requested output", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-build-missing-"));
  const output = join(scratch, "result");
  try
{
    const runner = { capture: async ({ command }) => { throw unavailable(command); } };
    await assert.rejects(
      buildCanonicalProject({ projectRoot: process.cwd(), outputRoot: output, runner, environment: {} }),
      error => error.code === "build-tools-unavailable" && /Install and start Docker/.test(error.hint),
    );
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("single-target host contracts reach their own reader rather than the reviewed-export reader", async t => {
  // Stop at policy selection, after input preflight and before any build tools run.
  const environment = { LEAN_BRIDGE_BUILD_BACKEND: "stop-after-preflight" };
  // The PHP sample is an overlay. Supply the toolchain from its host project.
  const php = await mkdtemp(join(tmpdir(), "lean-bridge-php-host-"));
  t.after(() => rm(php, { recursive: true, force: true }));
  await cp("tests/fixtures/php-host-tasks", php, { recursive: true });
  await cp("tests/fixtures/resource-tasks/lean-toolchain", join(php, "lean-toolchain"));
  const build = (fixture, ...targets) => buildCanonicalProject({
    projectRoot: resolve("tests/fixtures", fixture), targets, environment
  });
  for(const [fixture, target] of [
    ["ruby-host-meter", "rubygems"], ["python-host-meter", "pypi"]
    , ["perl-host-project", "cpan"], ["cpp-host-workshop", "cpp"]
    , [php, "php-native"], ["javascript-host-meter", "php-wasm"]
  ])
    await assert.rejects(build(fixture, target), { code: "invalid-build-backend" }, target);
  await assert.rejects(build("ruby-host-meter", "rubygems", "maven"), {
    code: "invalid-host-project", message: /host imports.*single.*target/iu
  });
  await assert.rejects(build(php, "php-native", "php-wasm"), { code: "invalid-host-project" });
});

test("reviewed synchronous IO keeps its resource configuration and rejects conflicting reviews", async t => {
  const projectRoot = await mkdtemp(join(tmpdir(), "lean-bridge-reviewed-io-"));
  t.after(() => rm(projectRoot, { recursive: true, force: true }));
  const copy = (from, to) => cp(resolve("tests/fixtures", from), join(projectRoot, to));
  await copy("resource-tasks/lean-toolchain", "lean-toolchain");
  await copy("resource-tasks/Shared.lean", "Shared.lean");
  await copy("jvm-sync-resources/Counter.lean", "Counter.lean");
  const review = "php-io-resources/evidence/binding-ir.json";
  await copy(review, "public.binding-ir.json");
  await writeFile(join(projectRoot, "lakefile.toml"), 'name="counter"\nversion="1.0.0"\n[[lean_lib]]\nname="Shared"\n[[lean_lib]]\nname="Counter"\n');
  await writeFile(join(projectRoot, "lean-bridge.exports.json"), canonicalJson({
    schemaVersion: 1
    , modules: ["Counter"]
    , resources: ["Shared.Badge", "Shared.Ticket"]
    , nativeEffects: ["filesystem"]
    , targets: { "php-native": { name: "lean-bridge/counter", version: "1.0.0" } }
  }));
  const request = { projectRoot, targets: ["php-native"], outputRoot: join(projectRoot, "out") };
  await assert.rejects(buildCanonicalProject({ ...request, environment: { LEAN_BRIDGE_BUILD_BACKEND: "stop-after-preflight" } }),
    { code: "invalid-build-backend" });
  await copy(review, "another.binding-ir.json");
  await assert.rejects(buildNativeProject(request), /Expected at most one reviewed public/u);
});

test("the build policy decides every route before anything runs and never falls back", () => {
  const expect = (routes, requested, outcome) => {
    const environment = requested === undefined ? {} : { LEAN_BRIDGE_BUILD_BACKEND: requested };
    const label = `${routes.join("+")} with ${requested ?? "no setting"}`;
    if(outcome === "isolated" || outcome === "host")
    {
      assert.equal(resolveBuildPolicy({ environment, routes }).mode, outcome, label);
      return;
    }
    assert.throws(() => resolveBuildPolicy({ environment, routes }), error => error instanceof CanonicalBuildError && error.code === outcome, label);
  };
  // Routes with a locked Docker or Nix build: every isolated request is accepted.
  for(const route of ["universal-fixture", "primitive-npm", "owned-npm"])
    for(const requested of [undefined, "auto", "docker", "nix"]) expect([route], requested, "isolated");
  // Python and CPAN packages build in the locked native engine or, when asked, on the host.
  for(const requested of [undefined, "auto", "docker", "nix"]) expect(["native-engine"], requested, "isolated");
  expect(["native-engine"], "host", "host");
  // A combined set is isolated when every member is, and stops at a member that is not.
  for(const requested of [undefined, "auto", "docker", "nix"]) expect(["native-engine", "owned-npm", "combined"], requested, "isolated");
  expect(["native-engine", "owned-npm", "combined"], "host", "host");
  expect(["native-engine", "php-wasm", "combined"], "auto", "isolated");
  // PHP-Wasm with primitive npm builds only isolated: primitive npm has no host build.
  expect(["php-wasm", "primitive-npm", "combined"], "nix", "isolated");
  expect(["php-wasm", "primitive-npm", "combined"], "host", "host-build-unsupported");
  // Only owned npm also has a host build.
  expect(["owned-npm"], "host", "host");
  expect(["primitive-npm"], "host", "host-build-unsupported");
  expect(["universal-fixture"], "host", "host-build-unsupported");
  // npm effects build in their engine or, when asked, with the local author SDK.
  for(const requested of [undefined, "auto", "docker", "nix"]) expect(["npm-effects"], requested, "isolated");
  expect(["npm-effects"], "host", "host");
  // Ordinary and owned PHP-Wasm build in their engine or, when asked, on the host.
  for(const requested of [undefined, "auto", "docker", "nix"]) expect(["php-wasm"], requested, "isolated");
  expect(["php-wasm"], "host", "host");
  // Routes without a locked build yet: auto and explicit isolated requests are refused, not run on the host.
  for(const requested of [undefined, "auto", "docker", "nix"]) expect(["native"], requested, "isolated-build-unavailable");
  expect(["native"], "host", "host");
  // A combined set builds in one mode, so every member must support it.
  expect(["native", "php-wasm", "owned-npm"], "host", "host");
  expect(["native", "owned-npm"], "auto", "isolated-build-unavailable");
  expect(["native", "primitive-npm"], "host", "host-build-unsupported");
  expect(["native", "primitive-npm"], "auto", "isolated-build-unavailable");
  expect(["native", "primitive-npm"], "nix", "isolated-build-unavailable");
  // Settings and routes are closed.
  expect(["native"], "podman", "invalid-build-backend");
  expect(["native"], "HOST", "invalid-build-backend");
  assert.throws(() => resolveBuildPolicy({ environment: {}, routes: ["wasm"] }), error => error.code === "invalid-build-route");
  assert.throws(() => resolveBuildPolicy({ environment: {}, routes: [] }), error => error.code === "invalid-build-route");

  const refused = (routes, requested) => {
    try
    { resolveBuildPolicy({ environment: { LEAN_BRIDGE_BUILD_BACKEND: requested }, routes, targets: ["c"] }); }
    catch(error)
    { return error; }
    assert.fail("expected a refusal");
  };
  const native = refused(["native"], "auto");
  assert.match(native.hint, /LEAN_BRIDGE_BUILD_BACKEND=host/);
  assert.deepEqual(native.details, { requested: "auto", routes: ["native"], targets: ["c"], missing: ["native"] });
  assert.match(refused(["native", "primitive-npm"], "auto").hint, /separately/);
  const primitive = refused(["native", "primitive-npm"], "host");
  assert.match(primitive.hint, /npm package separately/);
  assert.deepEqual(primitive.details.missing, ["primitive-npm"]);
  assert.match(refused(["primitive-npm"], "host").hint, /docker or nix/);
  for(const [route, capability] of Object.entries(buildRouteCapabilities))
    assert.ok(capability.isolated || capability.host, `${route} must have at least one build`);
});

test("the backend selector refuses host requests and native Nix off x86-64 Linux", async () => {
  const calls = [];
  const both = { capture: async ({ command }) => { calls.push(command); return { code: 0, stdout: command === "docker" ? "24.0.9\n" : "nix (Nix) 2.24.11\n", stderr: "" }; } };
  const nixOnly = { capture: async ({ command }) => { if(command === "docker") throw unavailable(command); return { code: 0, stdout: "nix (Nix) 2.24.11\n", stderr: "" }; } };
  await assert.rejects(detectBuildBackend({ runner: both, environment: { LEAN_BRIDGE_BUILD_BACKEND: "host" } }),
    error => error.code === "host-build-unsupported" && /docker or nix/.test(error.hint));
  assert.deepEqual(calls, [], "a host request is refused before probing");
  await assert.rejects(detectBuildBackend({ runner: both, environment: { LEAN_BRIDGE_BUILD_BACKEND: "nix" }, platform: "darwin/arm64" }),
    error => error.code === "nix-system-unsupported" && /LEAN_BRIDGE_BUILD_BACKEND=docker/.test(error.hint));
  assert.deepEqual(calls, [], "an unsupported Nix platform is refused before probing");
  await assert.rejects(detectBuildBackend({ runner: nixOnly, environment: {}, platform: "linux/arm64" }),
    error => error.code === "build-tools-unavailable" && /Native Nix builds run only on x86-64 Linux/.test(error.hint) && error.details.platform === "linux/arm64");
  assert.equal((await detectBuildBackend({ runner: both, environment: {}, platform: "darwin/arm64" })).backend, "docker");
  assert.equal((await detectBuildBackend({ runner: nixOnly, environment: {}, platform: "linux/x64" })).backend, "nix");
});

test("npm dry runs of packages with effects are recognized from the export configuration", async t => {
  // The CLI sends these to the package-set gate: their output is a package set, not a component bundle.
  for(const [fixture, expected] of [
    ["javascript-host-meter", true]
    , ["native-sync-io", true]
    , ["javascript-wasm-generated-tasks", true]
    , ["onboarding/owned-subtypes", false]
  ])
    assert.equal(await selectsNpmEffects({ projectRoot: `tests/fixtures/${fixture}` }), expected, fixture);
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-effects-route-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal(await selectsNpmEffects({ projectRoot: root }), false, "no configuration is a component package");
  await writeFile(join(root, "lean-bridge.exports.json"), "{");
  assert.equal(await selectsNpmEffects({ projectRoot: root }), false, "an unreadable configuration is left for the build to report");
});

test("the PHP-Wasm engine boundary holds its entry script's imports and keeps its compiler inputs closed", async () => {
  const { includedFiles } = JSON.parse(await readFile("nix/php-wasm-engine-source-boundary.json", "utf8"));
  const cli = new Set(JSON.parse(await readFile("config/cli-package.v1.json", "utf8")).files);
  const included = new Set(includedFiles);
  assert.deepEqual(includedFiles, [...included].sort(), "sorted and unique");
  assert.deepEqual(includedFiles.filter(path => !cli.has(path)), [], "an installed CLI ships every file the engine reads");
  const queue = ["scripts/run-php-wasm-engine.mjs"], seen = new Set();
  while(queue.length)
  {
    const path = queue.pop();
    if(seen.has(path)) continue;
    seen.add(path);
    assert.ok(included.has(path), `${path} is reached but not in the boundary`);
    if(!path.endsWith(".mjs")) continue;
    for(const match of (await readFile(path, "utf8")).matchAll(/(?:from|import\()\s*["'](\.{1,2}\/[^"']+\.m?js)["']/g))
    {
      const target = relative(process.cwd(), resolve(dirname(path), match[1]));
      if(await access(target, constants.F_OK).then(() => true, () => false)) queue.push(target);
    }
  }
  // The flake gives the engine its SDK and Lean; the compiler inputs come only from the request.
  const flake = await readFile("flake.nix", "utf8");
  const engine = flake.slice(flake.indexOf("php-wasm-build-engine = let"), flake.indexOf("run-php-wasm-engine.mjs"));
  assert.match(engine, /LEAN_BRIDGE_PHP_EMSDK='\$\{emsdk\}'/);
  assert.match(engine, /emsdk = phpWasmToolchain\.emsdk;/);
  assert.doesNotMatch(engine, /LEAN_BRIDGE_PHP_(INPUTS|SOURCE|COPIED_RUNTIME|LEAN_RUNTIME)/);
  const toolchain = await readFile("nix/php-wasm-toolchain.nix", "utf8");
  for(const pin of [phpWasmCopiedPins.emscriptenVersion, phpWasmCopiedPins.emscriptenCommit, phpWasmCopiedPins.emsdkCommit])
    assert.ok(toolchain.includes(pin), pin);
  // Outer settings never reach the script: it refuses them before reading anything.
  const run = promisify(execFile);
  const refused = async (environment, pattern) => assert.rejects(run(process.execPath, ["scripts/run-php-wasm-engine.mjs", "--request", "/absent/request.json", "--component", "/absent", "--output", "/absent/out"], { env: { PATH: process.env.PATH, ...environment } }), error => pattern.test(error.stderr));
  await refused({}, /needs LEAN_BRIDGE_PHP_EMSDK from the flake/);
  await refused({ LEAN_BRIDGE_PHP_EMSDK: "/sdk", LEAN_BRIDGE_LEAN_PREFIX: "/lean", LEAN_BRIDGE_PHP_INPUTS: "/inputs" }, /only from the request, not LEAN_BRIDGE_PHP_INPUTS/);
  await refused({ LEAN_BRIDGE_PHP_EMSDK: "/sdk", LEAN_BRIDGE_LEAN_PREFIX: "/lean" }, /ENOENT|no such file/);
});

test("the threaded SDK derivation reads only boundary files, all shipped in the CLI package", async () => {
  const { includedFiles, includedDirectoryPrefixes } = JSON.parse(await readFile("nix/task-sdk-source-boundary.json", "utf8"));
  const cli = new Set(JSON.parse(await readFile("config/cli-package.v1.json", "utf8")).files);
  assert.deepEqual(includedFiles, [...new Set(includedFiles)].sort(), "sorted and unique");
  assert.deepEqual(includedFiles.filter(path => !cli.has(path)), [], "an installed CLI can build its own threaded SDK");
  const core = JSON.parse(await readFile("nix/core-source-boundary.json", "utf8"));
  assert.deepEqual(includedDirectoryPrefixes, core.includedDirectoryPrefixes);
  for(const path of core.includedFiles) assert.ok(includedFiles.includes(path), path);
  const queue = ["scripts/prepare-javascript-task-init.mjs", "scripts/prepare-javascript-task-sdk.mjs"], seen = new Set();
  while(queue.length)
  {
    const path = queue.pop();
    if(seen.has(path)) continue;
    seen.add(path);
    assert.ok(includedFiles.includes(path), `${path} is reached but not in the boundary`);
    if(!path.endsWith(".mjs")) continue;
    for(const match of (await readFile(path, "utf8")).matchAll(/(?:from|import\()\s*["'](\.{1,2}\/[^"']+\.m?js)["']/g))
      queue.push(relative(process.cwd(), resolve(dirname(path), match[1])));
  }
  // Files the SDK build reads by path, and the reviewed Init manifest.
  const readByPath = [
    "config/lean-init-sources.v1.json"
    , "poc/lean-link-spike/component_scalar.cpp"
    , "src/backends/javascript/threaded-task-runtime.c"
    , "src/backends/javascript/task-notification.h"
    , "src/backends/native/task-resource-ledger.c"
    , "src/backends/native/task-resource-ledger.h"
  ];
  for(const path of readByPath)
    assert.ok(includedFiles.includes(path), path);
  const flake = await readFile("flake.nix", "utf8");
  const sdk = flake.slice(flake.indexOf("task-sdk = pkgs.stdenvNoCC.mkDerivation"), flake.indexOf("wasm-poc = pkgs.stdenvNoCC.mkDerivation"));
  assert.match(sdk, /src = taskSdkSource;/);
  assert.match(sdk, /LEAN_WASM_RUNTIME_PROFILE=threaded-task/);
  assert.match(sdk, /LEAN_WASM_RUNTIME_FACET=core/, "the core facet, as CI builds it");
  assert.match(sdk, /LEAN_WASM_EMSDK='\$\{wasmToolchain\.emsdk\}'/, "the npm engine's own Emscripten");
});

test("the reviewed Init source manifest is the pinned Lean commit's tree", async t => {
  const manifest = JSON.parse(await readFile("config/lean-init-sources.v1.json", "utf8"));
  assert.equal(manifest.kind, "lean-bridge-lean-init-sources");
  assert.equal(manifest.tree, "stage0/stdlib/Init");
  assert.deepEqual(Object.keys(manifest.entries), Object.keys(manifest.entries).sort());
  const checkout = ".toolchains/lean4-src";
  const available = await access(join(checkout, ".git"), constants.F_OK).then(() => true, () => false);
  if(!available)
  {
    t.skip("no pinned Lean checkout in .toolchains/lean4-src");
    return;
  }
  const run = promisify(execFile);
  const { stdout } = await run("git", ["-C", checkout, "ls-tree", "-r", manifest.leanCommit, "--", manifest.tree], { maxBuffer: 4 << 20 });
  const tree = Object.fromEntries(stdout.trimEnd().split("\n").map(row => {
    const [meta, path] = row.split("\t");
    const [mode, , sha1] = meta.split(" ");
    return [path, { mode, sha1 }];
  }));
  assert.deepEqual(manifest.entries, tree);
  // A changed source is caught by the same blob identity the script checks.
  const [path, item] = Object.entries(manifest.entries)[0];
  const bytes = Buffer.concat([await readFile(join(checkout, path)), Buffer.from("\n")]);
  const blob = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  assert.notEqual(blob, item.sha1);
});

test("a Lean source archive passes the Init check only when its whole tree matches the manifest", async t => {
  const commit = "f3b06c705e6c85f5314019d5d3baab0fec5b580c";
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-init-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const blob = bytes => createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  const files = { "stage0/stdlib/Init/Prelude.c": "// Lean compiler output\n", "stage0/stdlib/Init/Data/Nat.c": "// nat\n" };
  const entries = Object.fromEntries(Object.entries(files).sort()
    .map(([path, text]) => [path, { mode: "100644", sha1: blob(Buffer.from(text)) }]));
  const manifest = {
    schemaVersion: 1
    , kind: "lean-bridge-lean-init-sources"
    , leanCommit: commit
    , tree: "stage0/stdlib/Init"
    , entries
  };
  const fresh = async name => {
    const source = join(root, name);
    for(const [path, text] of Object.entries(files))
    {
      await mkdir(dirname(join(source, path)), { recursive: true });
      await writeFile(join(source, path), text);
    }
    await writeFile(join(source, ".lean-wasm-source-commit"), `${commit}\n`);
    return source;
  };
  assert.deepEqual([...(await verifyLeanInitArchive({ source: await fresh("good"), commit, manifest })).keys()], Object.keys(manifest.entries));
  const refused = async (name, change, pattern) => {
    const source = await fresh(name);
    await change(source);
    await assert.rejects(verifyLeanInitArchive({ source, commit, manifest }), pattern, name);
  };
  await refused("missing", source => rm(join(source, "stage0/stdlib/Init/Data/Nat.c")), /missing 1/);
  await refused("extra", source => writeFile(join(source, "stage0/stdlib/Init/Extra.c"), "x"), /extra 1/);
  await refused("changed", source => writeFile(join(source, "stage0/stdlib/Init/Prelude.c"), "// edited\n"), /Changed Init source/);
  await refused("symlink", async source => {
    await rm(join(source, "stage0/stdlib/Init/Data/Nat.c"));
    await symlink(join(source, "stage0/stdlib/Init/Prelude.c"), join(source, "stage0/stdlib/Init/Data/Nat.c"));
  }, /symbolic link/);
  await refused("revision", source => writeFile(join(source, ".lean-wasm-source-commit"), `${"0".repeat(40)}\n`), /not the pinned/);
  await assert.rejects(verifyLeanInitArchive({ source: await fresh("manifest"), commit, manifest: { ...manifest, leanCommit: "0".repeat(40) } }), /does not describe the pinned/);
});

test("the PHP-Wasm SDK check accepts a release archive that names its emsdk commit, and nothing else", async t => {
  const root = await mkdtemp(join(tmpdir(), "lean-bridge-php-emsdk-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for(const path of phpWasmCopiedCompilerFiles)
  {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), `${path}\n`);
  }
  const calls = [];
  const runner = { capture: async request => {
    calls.push(request.command);
    if(request.command === "git") return { code: 0, stdout: `${phpWasmCopiedPins.emsdkCommit}\n`, stderr: "" };
    return { code: 0, stdout: `emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) ${phpWasmCopiedPins.emscriptenVersion} (${phpWasmCopiedPins.emscriptenCommit})\n`, stderr: "" };
  } };
  // An emsdk checkout answers through Git.
  assert.equal((await phpWasmToolchain(root, runner)).compiler.emsdkCommit, phpWasmCopiedPins.emsdkCommit);
  assert.deepEqual(calls.map(command => command.split("/").at(-1)), ["git", "emcc"]);
  // The engine's SDK records the release it was unpacked from instead, and Git is not asked.
  const identity = { schemaVersion: 1, kind: "emsdk-release-archive", version: phpWasmCopiedPins.emscriptenVersion, emsdkCommit: phpWasmCopiedPins.emsdkCommit };
  await writeFile(join(root, "lean-bridge-toolchain.json"), JSON.stringify(identity));
  calls.length = 0;
  assert.equal((await phpWasmToolchain(root, runner)).compiler.emsdkCommit, phpWasmCopiedPins.emsdkCommit);
  assert.deepEqual(calls.map(command => command.split("/").at(-1)), ["emcc"]);
  // The npm toolchain's identity, another version, or another commit is refused.
  for(const declared of [{ ...identity, kind: "emscripten-release-archive" }, { ...identity, version: "6.0.6" }, { ...identity, emsdkCommit: "0".repeat(40) }])
  {
    await writeFile(join(root, "lean-bridge-toolchain.json"), JSON.stringify(declared));
    await assert.rejects(phpWasmToolchain(root, runner), /pinned Emscripten 3\.1\.68/);
  }
});

test("the native, npm effects, and PHP-Wasm engines report a refusal in the line the front door decodes", async () => {
  const run = promisify(execFile);
  const absent = ["--request", "/absent/request.json", "--component", "/absent", "--output", "/absent/out"];
  const refusals = [
    ["scripts/run-perl-engine.mjs", "Unknown native engine profile unlisted", { LEAN_BRIDGE_NATIVE_ENGINE_PROFILE: "unlisted" }]
    , ["scripts/run-npm-effects-engine.mjs", "The npm effects engine needs LEAN_BRIDGE_JS_TARGET_RUNTIME, the compiler's Lean runtime from the flake", {}]
    , ["scripts/run-php-wasm-engine.mjs", "The PHP-Wasm engine needs LEAN_BRIDGE_PHP_EMSDK from the flake", {}]
  ];
  for(const [script, message, environment] of refusals)
  {
    const failure = await run(process.execPath, [script, ...absent], { env: { PATH: process.env.PATH, ...environment } }).then(() => null, error => error);
    assert.ok(failure, `${script} must refuse`);
    assert.equal(failure.code, 1);
    // The runner reports a non-zero engine as build-command-failed, which the CLI shows only as a
    // generic failure; the decoded line restores the engine's own message.
    const decoded = decodeComponentEngineFailure(Object.assign(new Error("engine exited with status 1")
      , { code: "build-command-failed", details: { command: "nix", stderr: failure.stderr } }));
    assert.equal(decoded.code, "component-engine-failed", script);
    assert.equal(decoded.message, message);
  }
});

test("every npm effects profile, npm or PHP-Wasm, returns its release through the locked engine", async t => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-effects-profiles-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const runtime = join(scratch, "runtime");
  await mkdir(runtime);
  await writeFile(join(runtime, "main.mjs"), "export default {};\n");
  await writeFile(join(runtime, "main.wasm"), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
  const image = `lean-bridge-builder@sha256:${"a".repeat(64)}`;
  // The generated-task fixture, aimed at PHP-Wasm as tests/helpers/php-wasm-task-cli.mjs does.
  const phpTasks = async project => {
    const configuration = JSON.parse(await readFile(join(project, "lean-bridge.exports.json"), "utf8"));
    configuration.targets = { "php-wasm": { npm: { name: "@example/depot-php", version: "1.0.0" }, composer: { name: "example/lean-depot", version: "1.0.0" } } };
    await writeFile(join(project, "lean-bridge.exports.json"), JSON.stringify(configuration));
  };
  const cases = [
    ["javascript-host-meter", "npm", "javascript-wasm-host-release.json", null]
    , ["javascript-wasm-generated-tasks", "npm", "javascript-wasm-task-release.json", null]
    , ["javascript-wasm-generated-tasks", "php-wasm", "php-wasm-task-release.json", phpTasks]
  ];
  // The threaded runtime the engine's flake builds. Its bytes differ from the prepared runtime's.
  const task = { module: Buffer.from("export default { threads: true };\n"), wasm: Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 0]) };
  const prepared = { module: await readFile(join(runtime, "main.mjs")), wasm: await readFile(join(runtime, "main.wasm")) };
  const taskInputsSha256 = "7".repeat(64);
  // Stand in for the engine: read the staged request, then write one release manifest and the
  // runtime package it names where the engine writes its output.
  const engine = ({ manifest, target, ships, observed }) => ({ capture: async call => {
    if(call.command !== "docker") throw unavailable(call.command);
    if(call.args[0] !== "run") return { code: 0, stdout: "24.0.9\n", stderr: "" };
    const mount = flag => /source=([^,]+)/.exec(call.args.find(argument => argument.endsWith(flag)))[1];
    const requestDirectory = mount(",target=/workspace/request,readonly");
    observed.staged = (await readdir(requestDirectory)).sort();
    observed.request = JSON.parse(await readFile(join(requestDirectory, observed.staged.find(name => name.endsWith(".json"))), "utf8"));
    const name = call.args.find(argument => argument.startsWith("LEAN_BRIDGE_OUTPUT=")).slice("LEAN_BRIDGE_OUTPUT=/workspace/output/".length);
    const execution = join(mount(",target=/workspace/output"), name), handoff = `packages/${target}`;
    const files = [
      { path: "package/index.mjs", bytes: Buffer.from("export {};\n"), mode: 0o644 }
      , { path: `package/internal/${ships.stem}.mjs`, bytes: ships.module, mode: 0o644 }
      , { path: `package/internal/${ships.stem}.wasm`, bytes: ships.wasm, mode: 0o644 }
    ];
    const archive = createDeterministicTarGzFromFiles({ sourceDateEpoch: 1, files });
    await mkdir(join(execution, handoff), { recursive: true });
    await writeFile(join(execution, handoff, "lean-bridge-runtime-1.tgz"), archive);
    await writeFile(join(execution, manifest), JSON.stringify({
      schemaVersion: 1
      , profile: manifest.replace(/-release\.json$/u, "")
      , ...(manifest.includes("task") ? { taskInputsSha256 } : {})
      , packageSet: `${handoff}/package-set-receipt.json`
      , packages: [{ role: "runtime", artifacts: [{ path: "lean-bridge-runtime-1.tgz", bytes: archive.length, sha256: ships.recordedSha256 ?? sha256(archive) }] }]
    }));
    return { code: 0, stdout: "", stderr: "" };
  } });
  const environment = { LEAN_BRIDGE_BUILDER_IMAGE: image, LEAN_BRIDGE_RUNTIME_ROOT: runtime };
  for(const [fixture, target, manifest, prepare] of cases)
  {
    const project = join(scratch, `${fixture}-${target}`), output = join(scratch, `${fixture}-${target}-release`);
    await cp(`tests/fixtures/${fixture}`, project, { recursive: true });
    if(prepare) await prepare(project);
    const threaded = manifest.includes("task"), observed = {};
    const ships = threaded ? { stem: "task", ...task } : { stem: "main", ...prepared };
    const result = await buildCanonicalProject({ projectRoot: project, outputRoot: output, runner: engine({ manifest, target, ships, observed }), environment, targets: [target] });
    const { request } = observed;
    assert.equal(request.kind, "lean-bridge-npm-effects-build-request", fixture);
    assert.equal(request.target, target, `${fixture} names its target in the closed request`);
    assert.deepEqual(result.targets, [target]);
    assert.equal(result.profile, manifest.replace(/-release\.json$/u, ""));
    assert.equal(result.builder.mode, "isolated");
    assert.deepEqual(result.builder.routes, ["npm-effects"], "the record names the engine route the build took");
    assert.match(request.lakeSnapshotSha256, /^[a-f0-9]{64}$/u);
    assert.equal(result.lakeSnapshotSha256, request.lakeSnapshotSha256, "the builder record names the Lake snapshot the request pinned");
    assert.ok(await access(join(output, manifest), constants.F_OK).then(() => true));
    // The record names the runtime the package ships, hashed from the shipped runtime package.
    const pinned = { mainModuleSha256: sha256(prepared.module), mainWasmSha256: sha256(prepared.wasm) };
    if(threaded)
    {
      // Tasks and async iterators ship the engine's threaded runtime. The prepared single-threaded
      // runtime is neither pinned nor staged, and the record does not name it.
      assert.equal(request.runtime, null, `${fixture} ${target}`);
      assert.ok(!observed.staged.includes("runtime"), "no prepared runtime is staged for a threaded build");
      assert.deepEqual(result.sharedRuntime, { taskInputsSha256, taskModuleSha256: sha256(task.module), taskWasmSha256: sha256(task.wasm) });
      assert.ok(!Object.values(result.sharedRuntime).some(value => Object.values(pinned).includes(value)));
    }
    else
    {
      assert.deepEqual(request.runtime, pinned);
      assert.ok(observed.staged.includes("runtime"));
      assert.deepEqual(result.sharedRuntime, pinned);
    }
  }
  // A release that ships another runtime than its record would name is refused.
  const [hostFixture, , hostManifest] = cases[0], [taskFixture, , taskManifest] = cases[1];
  const refused = [
    [hostFixture, hostManifest, { stem: "main", module: prepared.module, wasm: task.wasm }, "a single-threaded package that ships Wasm other than the pinned runtime"]
    , [taskFixture, taskManifest, { stem: "main", ...prepared }, "a threaded package that ships the single-threaded runtime"]
    , [taskFixture, taskManifest, { stem: "task", ...task, recordedSha256: "0".repeat(64) }, "a runtime package that differs from the release's record of it"]
  ];
  for(const [index, [fixture, manifest, ships, label]] of refused.entries())
    await assert.rejects(buildCanonicalProject({
      projectRoot: join(scratch, `${fixture}-npm`)
      , outputRoot: join(scratch, `refused-${index}`)
      , runner: engine({ manifest, target: "npm", ships, observed: {} })
      , environment
      , targets: ["npm"]
    }), error => error.code === "invalid-engine-output", label);
  // A threaded project needs no prepared runtime at all: the CLI may have none installed.
  const bare = await buildCanonicalProject({
    projectRoot: join(scratch, `${taskFixture}-npm`)
    , outputRoot: join(scratch, "without-prepared-runtime")
    , runner: engine({ manifest: taskManifest, target: "npm", ships: { stem: "task", ...task }, observed: {} })
    , environment: { LEAN_BRIDGE_BUILDER_IMAGE: image, LEAN_BRIDGE_RUNTIME_ROOT: join(scratch, "absent-runtime") }
    , targets: ["npm"]
  });
  assert.equal(bare.sharedRuntime.taskWasmSha256, sha256(task.wasm));
});

test("the native engine's entry script builds the staged capture of a clean checkout that lacks its dependencies", async t => {
  // A project with a path dependency beside it and a Git dependency cached under `.lake`. The
  // checkout the engine is given has neither, as a clean clone of the project has neither.
  const context = await lakeWorkspaceFixture(t);
  const { root, directory, names } = context;
  const snapshot = await prepareLakeDependencySnapshot({ projectRoot: root, includeProject: true });
  const inventory = await inspectLeanProject(root);
  const checkout = join(directory, "checkout"), request = join(directory, "request");
  await cp(root, checkout, { recursive: true, filter: source => !source.includes("/.lake") });
  await mkdir(request);
  await writeLakeDependencySnapshot({ snapshot, outputRoot: join(request, "lake") });
  await writeFile(join(request, "native.json"), JSON.stringify({
    schemaVersion: 1
    , kind: "lean-bridge-native-build-request"
    , targets: ["cpan"]
    , configurationSha256: inventory.configurationRecord.sha256
    , sourceTreeSha256: inventory.sourceTreeSha256
    , lakeSnapshotSha256: snapshot.sha256
  }));
  // The script runs with no Lean, so it stops when it first needs the compiler. Everything before
  // that is the engine's own code: opening the capture, checking the checkout and the source
  // identity, and the tool-free checks of the build.
  const run = promisify(execFile);
  const engine = (component, output) => run(process.execPath
    , ["scripts/run-perl-engine.mjs", "--request", join(request, "native.json"), "--component", component, "--output", output]
    , { env: { PATH: process.env.PATH, LEAN_BRIDGE_LEAN_PREFIX: join(directory, "no-lean") } }).then(() => null, error => error);
  const reached = "Compiling checked native Lean exports";
  const failure = await engine(checkout, join(directory, "output"));
  assert.ok(failure, "the build stops without a compiler");
  assert.ok(failure.stderr.includes(reached), `the engine reached its build:\n${failure.stderr}`);
  await assert.rejects(access(join(checkout, ".lake"), constants.F_OK), error => error.code === "ENOENT");
  await assert.rejects(access(join(directory, "output"), constants.F_OK), error => error.code === "ENOENT");
  // A checkout whose root files differ from the capture is refused before the build starts.
  await saveLakeFile(checkout, `${names.root}.lean`, "def changed := 99\n");
  const refused = await engine(checkout, join(directory, "refused"));
  assert.ok(refused && !refused.stderr.includes(reached));
  const decoded = decodeComponentEngineFailure(Object.assign(new Error("engine exited with status 1")
    , { code: "build-command-failed", details: { command: "nix", stderr: refused.stderr } }));
  assert.equal(decoded.message, "Independent project files differ from the captured root inputs");
});

test("the npm effects engine takes a prepared runtime pin exactly when the package embeds that runtime", async t => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-effects-runtime-pin-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const run = promisify(execFile);
  const prepared = { "main.mjs": Buffer.from("export default {};\n"), "main.wasm": Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]) };
  const refusal = "The build request must pin the prepared shared runtime exactly when the package embeds it, which a package with tasks or async iterators does not";
  // A single-threaded project with no pin, and a threaded project with one.
  const pin = { mainModuleSha256: sha256(prepared["main.mjs"]), mainWasmSha256: sha256(prepared["main.wasm"]) };
  for(const [fixture, runtime] of [["javascript-host-meter", null], ["javascript-wasm-generated-tasks", pin]])
  {
    const project = join(scratch, fixture), directory = join(scratch, `${fixture}-request`), output = join(scratch, `${fixture}-output`);
    await cp(`tests/fixtures/${fixture}`, project, { recursive: true });
    const inventory = await inspectLeanProject(project);
    const snapshot = await prepareLakeDependencySnapshot({ projectRoot: project, includeProject: true, allowMissingLock: true });
    await mkdir(join(directory, "runtime"), { recursive: true });
    await writeLakeDependencySnapshot({ snapshot, outputRoot: join(directory, "lake") });
    for(const [name, bytes] of Object.entries(prepared)) await writeFile(join(directory, "runtime", name), bytes);
    await writeFile(join(directory, "request.json"), JSON.stringify({
      schemaVersion: 1
      , kind: "lean-bridge-npm-effects-build-request"
      , configurationSha256: inventory.configurationRecord.sha256
      , sourceTreeSha256: inventory.sourceTreeSha256
      , lakeSnapshotSha256: snapshot.sha256
      , runtime
      , target: "npm"
    }));
    const failure = await run(process.execPath, ["scripts/run-npm-effects-engine.mjs", "--request", join(directory, "request.json"), "--component", project, "--output", output]
      , { env: { PATH: process.env.PATH, LEAN_BRIDGE_JS_TARGET_RUNTIME: join(scratch, "unused"), LEAN_BRIDGE_JS_TASK_INPUTS: join(scratch, "unused") } }).then(() => null, error => error);
    assert.ok(failure, `${fixture} must be refused`);
    const decoded = decodeComponentEngineFailure(Object.assign(new Error("engine exited with status 1")
      , { code: "build-command-failed", details: { command: "nix", stderr: failure.stderr } }));
    assert.equal(decoded.message, refusal, fixture);
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
  }
});

test("every engine builds from the Lake capture its request pins", async () => {
  // The front door stages the pinned capture beside the request. An engine that recaptured the
  // checkout it was given would fail on a clean checkout without dependency caches. A combined set
  // compares each member's recorded snapshot with the front door's capture, so an engine that
  // verified the capture but built without it fails multi-profile agreement.
  const builds = [
    ["scripts/run-perl-engine.mjs", "buildNativeProject({"]
    , ["scripts/run-php-wasm-engine.mjs", "buildPhpWasmProject({"]
    , ["scripts/run-npm-effects-engine.mjs", "buildJavaScriptIOProject({"]
  ];
  const opened = /openStagedLakeCapture\(\{\s*requestPath: flags\.get\("--request"\)\s*, expectedSha256: request\.lakeSnapshotSha256\s*, componentRoot: flags\.get\("--component"\)\s*\}\)/u;
  for(const [script, call] of builds)
  {
    const source = await readFile(script, "utf8");
    assert.match(source, opened, `${script} opens the capture the request pins`);
    assert.doesNotMatch(source, /prepareLakeDependencySnapshot/u, `${script} does not recapture the checkout it was given`);
    const start = source.lastIndexOf(call);
    const argumentsText = source.slice(start, source.indexOf("})", start));
    assert.ok(start >= 0 && argumentsText.includes("lakeSnapshot") && /\bprojectRoot\b/u.test(argumentsText), `${script} builds the capture's project from it`);
  }
});

test("a build handed a caller's capture rechecks only the root files of its checkout", async () => {
  // The reproducibility gate builds clean checkouts from one capture of the author's tree. They
  // have no dependency caches, so a builder that was handed the capture compares the root files
  // and leaves the full recheck to whoever captured the tree. A builder that captured the tree
  // itself still rechecks all of it.
  const recheck = "await (lakeSnapshot ? verifyLakeSnapshotProject : verifyLakeSnapshotSourceTree)({ snapshot: intent.lakeSnapshot, projectRoot: project, signal });";
  for(const file of ["src/build/multi-profile-project.mjs", "src/build/javascript-wasm-owned-project.mjs"])
  {
    const source = await readFile(file, "utf8");
    assert.equal(source.split(recheck).length, 2, `${file} selects the recheck by who captured the tree`);
    assert.equal(source.split("verifyLakeSnapshotSourceTree({").length, 1, `${file} has no unconditional full recheck`);
  }
  const frontDoor = await readFile("src/build/canonical-build.mjs", "utf8");
  assert.match(frontDoor, /if\(authorized\) await verifyLakeSnapshotProject\(\{ snapshot: authorized, projectRoot: root, signal \}\);\n\tconst lakeSnapshot = authorized \?\? await prepareLakeDependencySnapshot\(/u);
  // Each locked engine and each member of a combined set receives the caller's capture.
  assert.equal(frontDoor.split("\t\t, lakeSnapshot\n\t\t, cache\n\t\t, kind: \"lean-bridge-").length, 4);
  assert.equal(frontDoor.split("lakeSnapshot: options.lakeSnapshot").length, 3);
});

test("a combined set keeps each member's backend and its PHP-Wasm compiler inputs", async () => {
  const inputs = { identity: "d".repeat(64) };
  const set = combinedMemberProvenance({
    npm: { backend: "nix", output: "/unused" }
    , native: { backend: "native-nix", lakeSnapshotSha256: "1".repeat(64) }
    , php: { backend: "native-nix", phpWasmInputs: inputs }
    , nativeTargets: ["php-native", "pypi"]
  });
  assert.deepEqual(set.members, [
    { targets: ["npm"], backend: "nix" }
    , { targets: ["php-native", "pypi"], backend: "native-nix" }
    , { targets: ["php-wasm"], backend: "native-nix", phpWasmInputs: inputs }
  ]);
  // The set carries the inputs where a PHP-Wasm build alone carries them, so the gate compares them.
  assert.deepEqual(set.phpWasmInputs, inputs);
  // A set without PHP-Wasm has none, and a host member reports no backend.
  const host = combinedMemberProvenance({ npm: {}, native: {}, php: null, nativeTargets: ["cpan"] });
  assert.deepEqual(host, { members: [{ targets: ["npm"], backend: null }, { targets: ["cpan"], backend: null }] });
  // The build returns exactly this beside its manifest.
  const source = await readFile("src/build/multi-profile-project.mjs", "utf8");
  assert.equal(source.split(", ...combinedMemberProvenance({ npm: wasm, native: built, php, nativeTargets })").length, 2);
  assert.match(source, /const wasm = npmSelected \? await buildWasm\(/u);

  // The builder record names each member's transport, and the set's when they agree.
  assert.deepEqual(builderTransport({ mode: "isolated", members: set.members }), {
    transport: "nix"
    , members: [{ targets: ["npm"], transport: "nix" }, { targets: ["php-native", "pypi"], transport: "nix" }, { targets: ["php-wasm"], transport: "nix" }]
  });
  const mixed = builderTransport({ mode: "isolated", members: [{ targets: ["npm"], backend: "docker" }, { targets: ["php-wasm"], backend: "native-nix" }] });
  assert.deepEqual([mixed.transport, mixed.members.map(member => member.transport)], ["mixed", ["docker", "nix"]]);
  // A single build and a host build are named as before.
  assert.deepEqual(builderTransport({ mode: "isolated", backend: "docker-nix" }), { transport: "docker", members: null });
  assert.deepEqual(builderTransport({ mode: "isolated", backend: undefined }), { transport: "isolated", members: null });
  assert.deepEqual(builderTransport({ mode: "host", members: host.members }), { transport: "host", members: null });
});

test("a test run that requires a declared backend refuses a build that declares none", () => {
  const strict = { LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND: "1" };
  assert.throws(() => resolveBuildPolicy({ environment: strict, routes: ["native-engine"] }),
    error => error.code === "undeclared-build-backend" && /LEAN_BRIDGE_BUILD_BACKEND/.test(error.hint));
  // Any explicit choice satisfies it, the default included; without the requirement nothing changes.
  for(const declared of ["auto", "docker", "nix", "host"])
    assert.equal(resolveBuildPolicy({ environment: { ...strict, LEAN_BRIDGE_BUILD_BACKEND: declared }, routes: ["native-engine"] }).mode, declared === "host" ? "host" : "isolated");
  // The requirement also comes from the test process itself, for environments built from scratch.
  const outer = process.env.LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND;
  try
  {
    process.env.LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND = "1";
    assert.throws(() => resolveBuildPolicy({ environment: { PATH: "/usr/bin" }, routes: ["native-engine"] }), error => error.code === "undeclared-build-backend");
    assert.equal(resolveBuildPolicy({ environment: { LEAN_BRIDGE_BUILD_BACKEND: "host" }, routes: ["native-engine"] }).mode, "host");
    delete process.env.LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND;
    assert.equal(resolveBuildPolicy({ environment: {}, routes: ["native-engine"] }).mode, "isolated");
  }
  finally
  {
    if(outer === undefined) delete process.env.LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND;
    else process.env.LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND = outer;
  }
});

test("refused build requests run nothing and write nothing", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-build-policy-"));
  const calls = [];
  const runner = { capture: async request => { calls.push(request.command); throw unavailable(request.command); } };
  try
{
    const project = join(scratch, "project");
    await mkdir(project);
    // An isolated PHP-Wasm build takes prepared compiler inputs only, and checks them before
    // anything runs.
    const cases = [
      [["c", "cobol"], "auto", "invalid-package-targets"]
      , [["cobol"], "nix", "invalid-package-targets"]
      , [["php-wasm"], "nix", "isolated-build-unavailable", { LEAN_BRIDGE_PHP_SOURCE: join(scratch, "php-src") }]
      , [["php-wasm"], "docker", "php-wasm-toolchain-unavailable", { LEAN_BRIDGE_PHP_INPUTS: join(scratch, "absent-inputs") }]
      , [["c"], "podman", "invalid-build-backend"]
    ];
    for(const [targets, requested, code, extra = {}] of cases)
    {
      const output = join(scratch, `result-${targets.join("-")}-${requested}`);
      const environment = { ...(requested === undefined ? {} : { LEAN_BRIDGE_BUILD_BACKEND: requested }), ...extra };
      await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment, targets }),
        error => error.code === code, `${targets.join(",")} with ${requested ?? "no setting"}`);
      await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
    }
    assert.deepEqual(calls, [], "no probe, compiler, or engine ran");
    assert.deepEqual(await readdir(project), []);
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("a host build names its tools before compiling and stops when one is missing", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-host-tools-"));
  const calls = [];
  const runner = { capture: async request => { calls.push([request.command, ...request.args].join(" ")); return { code: 0, stdout: "tool 1.0\n", stderr: "" }; } };
  try
{
    const project = join(scratch, "project"), prefix = join(scratch, "lean"), output = join(scratch, "result");
    await mkdir(project);
    await mkdir(join(prefix, "bin"), { recursive: true });
    await writeFile(join(prefix, "bin", "lean"), "#!/bin/sh\n", { mode: 0o755 });
    const environment = { LEAN_BRIDGE_BUILD_BACKEND: "host", LEAN_BRIDGE_LEAN_PREFIX: prefix, CC: "lean-bridge-missing-cc", PATH: join(scratch, "empty") };
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment, targets: ["c"] }),
      error => error.code === "host-tool-unavailable" && /lean-bridge-missing-cc/.test(error.message));
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
    assert.deepEqual(calls, [`${await realpath(join(prefix, "bin", "lean"))} --version`], "only the tools already found were queried, and nothing compiled");
    assert.deepEqual(await readdir(project), []);
    // Python and CPAN host builds compile with the same C compiler, so they check it too.
    calls.length = 0;
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment, targets: ["pypi"] }),
      error => error.code === "host-tool-unavailable" && /lean-bridge-missing-cc/.test(error.message));
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
    // A target's own tool is checked too: its setting when given, otherwise the packager's
    // default on PATH, so a missing python3 or perl stops the build before it compiles.
    const tool = join(scratch, "tool");
    await writeFile(tool, "#!/bin/sh\n", { mode: 0o755 });
    const withCc = { ...environment, CC: tool };
    for(const [targets, missing] of [[["pypi"], "python3"], [["cpan"], "perl"], [["nuget"], "dotnet"], [["wit-wasi"], "wasm-tools"]])
    {
      calls.length = 0;
      await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment: withCc, targets }),
        error => error.code === "host-tool-unavailable" && error.message.includes(`needs ${missing},`), missing);
      await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
    }
    calls.length = 0;
    const cpan = perls => {
      const selected = { ...withCc, LEAN_BRIDGE_PERLS: perls };
      return buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment: selected, targets: ["cpan"] });
    };
    await assert.rejects(cpan(JSON.stringify([tool, join(scratch, "absent-perl")]))
      , error => error.code === "host-tool-unavailable" && /absent-perl/.test(error.message));
    assert.ok(calls.includes(`${await realpath(tool)} --version`), "each listed Perl is queried in turn");
    await assert.rejects(cpan("perl"), error => error.code === "invalid-perl-selection");
    // Without a Lean prefix the build looks for lean on its PATH, and names it when it is missing.
    calls.length = 0;
    const withoutPrefix = { ...withCc };
    delete withoutPrefix.LEAN_BRIDGE_LEAN_PREFIX;
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment: withoutPrefix, targets: ["c"] }),
      error => error.code === "host-tool-unavailable" && /needs lean,/.test(error.message));
    assert.deepEqual(calls, [], "nothing ran before lean was found");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("Python and CPAN packages build in the locked native engine with a pinned request", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-native-engine-"));
  try
{
    const project = join(scratch, "project");
    await mkdir(project);
    for(const file of ["OnboardingSmall.lean", "lakefile.toml", "lean-toolchain"])
      await writeFile(join(project, file), await readFile(join("tests/fixtures/onboarding/small", file)));
    const targets = {
      pypi: { name: "onboarding-small", version: "1.0.0" }
      , cpan: { module: "LeanBridge::OnboardingSmall", version: "1.000" }
    };
    await writeFile(join(project, "lean-bridge.exports.json"), JSON.stringify({ schemaVersion: 1, modules: ["OnboardingSmall"], targets }));
    const calls = [];
    const runner = available => ({ capture: async request => {
      calls.push(request);
      if(request.command === "docker" && request.args[0] === "run")
        throw Object.assign(new Error("engine stopped by the test"), { code: "test-stop" });
      if(request.args.includes("run"))
      {
        const requestPath = request.args[request.args.indexOf("--request") + 1];
        calls.at(-1).request = JSON.parse(await readFile(requestPath, "utf8"));
        const capture = join(dirname(requestPath), "lake");
        calls.at(-1).staged = {
          directory: dirname(requestPath)
          , captureSha256: sha256(await readFile(join(capture, "lake-dependency-snapshot.json")))
          , source: await readFile(join(capture, "root/OnboardingSmall.lean"), "utf8")
        };
        throw Object.assign(new Error("engine stopped by the test"), { code: "test-stop" });
      }
      if(!available.includes(request.command)) throw unavailable(request.command);
      return { code: 0, stdout: request.command === "docker" ? "24.0.9\n" : "nix (Nix) 2.24.11\n", stderr: "" };
    } });

    const output = join(scratch, "result");
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner: runner(["nix"]), environment: {}, targets: ["pypi", "perl"] }));
    const run = calls.find(call => call.args.includes("run"));
    assert.ok(run, "the engine ran through native Nix");
    assert.match(run.args[run.args.indexOf("run") + 2], /#native-build-engine$/u, "only the closed native engine output runs");
    assert.deepEqual(Object.keys(run.request).sort(), ["configurationSha256", "kind", "lakeSnapshotSha256", "schemaVersion", "sourceTreeSha256", "targets"]);
    assert.deepEqual([run.request.kind, run.request.targets], ["lean-bridge-native-build-request", ["pypi", "cpan"]]);
    assert.match(run.request.sourceTreeSha256, /^[a-f0-9]{64}$/u);
    assert.match(run.request.lakeSnapshotSha256, /^[a-f0-9]{64}$/u);
    assert.equal(run.args[run.args.indexOf("--component") + 1], project);
    // The pinned capture is staged beside the request, outside the project it was taken from.
    assert.equal(run.staged.captureSha256, run.request.lakeSnapshotSha256, "the staged capture is the one the request pins");
    assert.equal(run.staged.source, await readFile(join(project, "OnboardingSmall.lean"), "utf8"));
    assert.ok(relative(project, run.staged.directory).startsWith(".."), "the request and capture are staged outside the project");
    await assert.rejects(access(run.staged.directory, constants.F_OK), error => error.code === "ENOENT", "the staged request and capture are removed");
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
    assert.deepEqual((await readdir(scratch)).sort(), ["project"], "the engine's work directory is removed");

    // Docker runs the same engine through the builder image, naming the output from the closed set.
    calls.length = 0;
    const image = `lean-bridge-builder@sha256:${"a".repeat(64)}`;
    const dockerOnly = {
      projectRoot: project
      , outputRoot: output
      , runner: runner(["docker"])
      , environment: { LEAN_BRIDGE_BUILDER_IMAGE: image }
      , targets: ["pypi"]
    };
    await assert.rejects(buildCanonicalProject(dockerOnly));
    const docker = calls.find(call => call.command === "docker" && call.args[0] === "run");
    assert.ok(docker, "the engine ran through Docker");
    assert.ok(docker.args.includes("LEAN_BRIDGE_ENGINE_OUTPUT=native-build-engine"));
    assert.deepEqual(docker.args.slice(-2), [image, "component"]);
    assert.ok(docker.args.some(argument => argument.endsWith(",target=/workspace/component,readonly")), "the source is mounted read-only");
    assert.equal(calls.some(call => call.args.includes("--project")), false, "nothing ran outside the engine");
    // Docker has to see the staged request and capture, so they honor the staging root.
    calls.length = 0;
    const stagingRoot = join(scratch, "docker-staging");
    await mkdir(stagingRoot);
    await assert.rejects(buildCanonicalProject({ ...dockerOnly, environment: { ...dockerOnly.environment, LEAN_BRIDGE_DOCKER_STAGING_ROOT: stagingRoot } }));
    const staged = calls.find(call => call.command === "docker" && call.args[0] === "run")
      .args.find(argument => argument.endsWith(",target=/workspace/request,readonly"));
    assert.ok(/source=([^,]+)/u.exec(staged)[1].startsWith(`${await realpath(stagingRoot)}/.lean-bridge-locked-request-`), "the request mount comes from the staging root");
    assert.deepEqual(await readdir(stagingRoot), [], "the staged request is removed");
    await rm(stagingRoot, { recursive: true });
    // A staging root inside the project is refused: a capture is never written into its own source.
    await mkdir(join(project, "staging"));
    await assert.rejects(buildCanonicalProject({ ...dockerOnly, environment: { ...dockerOnly.environment, LEAN_BRIDGE_DOCKER_STAGING_ROOT: join(project, "staging") } })
      , error => error.code === "invalid-output-root");
    await rm(join(project, "staging"), { recursive: true });
    assert.deepEqual((await readdir(scratch)).sort(), ["project"], "a refused staging root leaves no work directory");
    // A staging root that does not exist yet is created, as for the component engine.
    calls.length = 0;
    const absentRoot = join(scratch, "absent", "staging");
    await assert.rejects(buildCanonicalProject({ ...dockerOnly, environment: { ...dockerOnly.environment, LEAN_BRIDGE_DOCKER_STAGING_ROOT: absentRoot } }));
    assert.ok(calls.some(call => call.command === "docker" && call.args[0] === "run"), "the engine ran from the new staging root");
    assert.deepEqual(await readdir(absentRoot), []);
    await rm(join(scratch, "absent"), { recursive: true });
    // One that cannot be created stops the build before anything is written beside the output.
    await writeFile(join(scratch, "occupied"), "not a directory\n");
    await assert.rejects(buildCanonicalProject({ ...dockerOnly, environment: { ...dockerOnly.environment, LEAN_BRIDGE_DOCKER_STAGING_ROOT: join(scratch, "occupied", "staging") } })
      , error => ["ENOTDIR", "EEXIST"].includes(error.code));
    assert.deepEqual((await readdir(scratch)).sort(), ["occupied", "project"], "no work directory is left beside the output");
    await rm(join(scratch, "occupied"));
    // Once the engine has started, a failure is final: with Nix also available, nothing runs
    // after the failed Docker build, neither Nix nor a host compiler, and no output appears.
    // With Nix present, Docker first copies the engine closure into a host cache, as real Nix does.
    calls.length = 0;
    const cacheRoot = join(scratch, "docker-nix-cache");
    const both = runner(["docker", "nix"]);
    const withCache = { capture: async request => {
      const verb = request.command === "nix" ? request.args.find(argument => ["build", "copy"].includes(argument)) : undefined;
      if(verb === "build")
      {
        calls.push(request);
        const engineOutput = request.args.at(-1).split("#").at(-1);
        return { code: 0, stdout: `/nix/store/${"a".repeat(32)}-lean-bridge-${engineOutput.replace("-build-engine", "-engine")}\n`, stderr: "" };
      }
      if(verb === "copy")
      {
        calls.push(request);
        const storePath = request.args.at(-1), program = join(cacheRoot, storePath, "bin", basename(storePath).slice(33));
        await mkdir(dirname(program), { recursive: true });
        await writeFile(program, "");
        return { code: 0, stdout: "", stderr: "" };
      }
      return both.capture(request);
    } };
    const environment = { ...dockerOnly.environment, LEAN_BRIDGE_DOCKER_NIX_CACHE_ROOT: cacheRoot };
    await assert.rejects(buildCanonicalProject({ ...dockerOnly, environment, runner: withCache }), error => error.code === "test-stop");
    const started = calls.findIndex(call => call.command === "docker" && call.args[0] === "run");
    assert.ok(started >= 0, "the Docker engine started");
    assert.deepEqual(calls.slice(started + 1), [], "nothing runs after the engine fails");
    assert.equal(calls.some(call => ["lean", "lake", "cc", "gcc", "c++", "perl", "python3"].includes(basename(call.command))), false, "no host tool ran");
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
    // Each request takes the smallest output whose toolchains cover it: the base engine for C,
    // C++, Python and CPAN, the base plus one family, or the full engine for a set that spans
    // families.
    const outputsByTargets = [
      [["c", "cpp"], "native-build-engine"]
      , [["pypi", "rubygems"], "native-build-engine-managed"]
      , [["php-native"], "native-build-engine-managed"]
      , [["nuget", "cpan"], "native-build-engine-managed"]
      , [["maven"], "native-build-engine-jvm"]
      , [["c", "cargo"], "native-build-engine-rust"]
      , [["wit-wasi", "pypi"], "native-build-engine-wit"]
      , [["rubygems", "cargo"], "native-build-engine-full"]
      , [["maven", "wit-wasi", "cpan"], "native-build-engine-full"]
    ];
    for(const [targets, engineOutput] of outputsByTargets)
    {
      calls.length = 0;
      await assert.rejects(buildCanonicalProject({ ...dockerOnly, targets }));
      const args = calls.find(call => call.command === "docker" && call.args[0] === "run")?.args ?? [];
      assert.deepEqual(args.filter(argument => argument.startsWith("LEAN_BRIDGE_ENGINE_OUTPUT=")), [`LEAN_BRIDGE_ENGINE_OUTPUT=${engineOutput}`], targets.join(","));
    }
    calls.length = 0;
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner: runner(["nix"]), environment: {}, targets: ["rubygems"] }));
    const familyRun = calls.find(call => call.args.includes("run"));
    assert.match(familyRun.args[familyRun.args.indexOf("run") + 2], /#native-build-engine-managed$/u, "native Nix runs the family output by name");
    assert.deepEqual(familyRun.request.targets, ["rubygems"]);
    calls.length = 0;
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner: runner(["nix"]), environment: {}, targets: ["pypi", "cargo", "maven"] }));
    const fullRun = calls.find(call => call.args.includes("run"));
    assert.match(fullRun.args[fullRun.args.indexOf("run") + 2], /#native-build-engine-full$/u, "a set spanning families runs the full output");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("the locked engines apply the cache policy under Nix and Docker and refuse what a backend cannot do", async t => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-locked-cache-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const project = join(scratch, "project"), cacheRoot = join(scratch, "docker-nix-cache");
  await mkdir(project);
  for(const file of ["OnboardingSmall.lean", "lakefile.toml", "lean-toolchain"])
    await writeFile(join(project, file), await readFile(join("tests/fixtures/onboarding/small", file)));
  await writeFile(join(project, "lean-bridge.exports.json"), JSON.stringify({ schemaVersion: 1, modules: ["OnboardingSmall"], targets: { pypi: { name: "onboarding-small", version: "1.0.0" } } }));
  const image = `lean-bridge-builder@sha256:${"a".repeat(64)}`;
  // Stop at the engine, having recorded every command before it. With Nix present, Docker first
  // copies the engine closure into a host cache, as real Nix does.
  const build = async ({ available, cache, environment = {}, projectRoot = project, targets = ["pypi"] }) => {
    const calls = [];
    const runner = { capture: async request => {
      const verb = request.command === "nix" ? request.args.find(argument => ["build", "copy", "run"].includes(argument)) : undefined;
      if(request.args[0] === "--version" || request.args[0] === "info")
      {
        if(!available.includes(request.command)) throw unavailable(request.command);
        return { code: 0, stdout: request.command === "docker" ? "24.0.9\n" : "nix (Nix) 2.24.11\n", stderr: "" };
      }
      calls.push(request);
      if(verb === "build") return { code: 0, stdout: `/nix/store/${"a".repeat(32)}-lean-bridge-${request.args.at(-1).split("#").at(-1).replace("-build-engine", "-engine")}\n`, stderr: "" };
      if(verb === "copy")
      {
        const storePath = request.args.at(-1), program = join(cacheRoot, storePath, "bin", basename(storePath).slice(33));
        await mkdir(dirname(program), { recursive: true });
        await writeFile(program, "");
        return { code: 0, stdout: "", stderr: "" };
      }
      throw Object.assign(new Error("engine stopped by the test"), { code: "test-stop" });
    } };
    const error = await buildCanonicalProject({
      projectRoot
      , outputRoot: join(scratch, "result")
      , runner
      , environment: { LEAN_BRIDGE_DOCKER_NIX_CACHE_ROOT: cacheRoot, ...environment }
      , targets
      , cache
    }).then(() => null, failure => failure);
    const nix = verb => calls.filter(call => call.command === "nix" && call.args.includes(verb));
    return { calls, error, nix, docker: calls.find(call => call.command === "docker" && call.args[0] === "run") };
  };
  const store = call => call.args.includes("--store") ? call.args[call.args.indexOf("--store") + 1] : null;

  // Native Nix: each policy reaches the engine's own invocation.
  const use = await build({ available: ["nix"], cache: { policy: "use", directory: null } });
  assert.equal(use.error.code, "test-stop");
  assert.deepEqual([use.nix("run").length, use.nix("run")[0].args.includes("--refresh"), store(use.nix("run")[0])], [1, false, null]);
  const refresh = await build({ available: ["nix"], cache: { policy: "refresh", directory: null } });
  assert.deepEqual([refresh.nix("run")[0].args.includes("--refresh"), store(refresh.nix("run")[0])], [true, null]);
  assert.ok(refresh.nix("run")[0].args.indexOf("--refresh") < refresh.nix("run")[0].args.indexOf("run"), "refresh is a Nix option, not an engine argument");
  // Off builds the engine closure in a private store, outside the project, and removes it.
  const off = await build({ available: ["nix"], cache: { policy: "off", directory: null } });
  const privateStore = /^local\?root=(.+-nix-store)$/u.exec(store(off.nix("run")[0]))?.[1];
  assert.ok(privateStore, "a private store is selected when caching is off");
  assert.ok(relative(project, privateStore).startsWith(".."), "the private store is outside the project");
  assert.equal(off.nix("run")[0].args.includes("--refresh"), false);
  await assert.rejects(access(privateStore, constants.F_OK), error => error.code === "ENOENT", "the private store is removed");
  // A directory names the store to use.
  const custom = join(scratch, "custom-store");
  const directory = await build({ available: ["nix"], cache: { policy: "use", directory: custom } });
  assert.equal(store(directory.nix("run")[0]), `local?root=${custom}`);

  // Docker: the policy governs the engine closure it copies from Nix into its cache.
  const pinned = { LEAN_BRIDGE_BUILDER_IMAGE: image };
  const dockerUse = await build({ available: ["docker", "nix"], cache: { policy: "use", directory: null }, environment: pinned });
  assert.deepEqual([dockerUse.nix("build").length, dockerUse.nix("copy").length], [1, 1]);
  assert.ok(![...dockerUse.nix("build"), ...dockerUse.nix("copy")].some(call => call.args.includes("--refresh")));
  assert.ok(dockerUse.docker.args.some(argument => argument.endsWith(",target=/nix/store,readonly")), "the cached closure is mounted");
  const dockerRefresh = await build({ available: ["docker", "nix"], cache: { policy: "refresh", directory: null }, environment: pinned });
  assert.ok([...dockerRefresh.nix("build"), ...dockerRefresh.nix("copy")].every(call => call.args.includes("--refresh")), "refresh reaches both Nix commands");
  assert.deepEqual([dockerRefresh.nix("build").length, dockerRefresh.nix("copy").length], [1, 1]);
  const dockerOff = await build({ available: ["docker", "nix"], cache: { policy: "off", directory: null }, environment: pinned });
  assert.deepEqual([dockerOff.nix("build").length, dockerOff.nix("copy").length], [0, 0], "off uses no cached closure");
  assert.ok(dockerOff.docker && !dockerOff.docker.args.some(argument => argument.endsWith(",target=/nix/store,readonly")));
  // Docker cannot take a store directory, and says so before it runs anything.
  const dockerDirectory = await build({ available: ["docker", "nix"], cache: { policy: "use", directory: custom }, environment: pinned });
  assert.equal(dockerDirectory.error.code, "cache-directory-unsupported");
  assert.deepEqual(dockerDirectory.calls, []);

  // Settings no backend can honor stop before any probe.
  for(const cache of [{ policy: "always", directory: null }, { policy: "off", directory: custom }, { policy: "use", directory: 7 }, null])
  {
    const refused = await build({ available: ["nix"], cache });
    assert.ok(["invalid-cache-policy", "invalid-cache-directory"].includes(refused.error.code), JSON.stringify(cache));
    assert.deepEqual(refused.calls, []);
  }

  // The npm effects engine takes the same policy.
  const effects = join(scratch, "effects"), runtime = join(scratch, "runtime");
  await cp("tests/fixtures/javascript-host-meter", effects, { recursive: true });
  await mkdir(runtime);
  await writeFile(join(runtime, "main.mjs"), "export default {};\n");
  await writeFile(join(runtime, "main.wasm"), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
  const effectsRefresh = await build({ available: ["nix"], cache: { policy: "refresh", directory: null }, environment: { LEAN_BRIDGE_RUNTIME_ROOT: runtime }, projectRoot: effects, targets: ["npm"] });
  assert.match(effectsRefresh.nix("run")[0].args.find(argument => argument.includes("#")), /#npm-effects-build-engine$/u);
  assert.ok(effectsRefresh.nix("run")[0].args.includes("--refresh"));
  // So does the PHP-Wasm engine: every call passes the request's policy on.
  const frontDoor = await readFile("src/build/canonical-build.mjs", "utf8");
  for(const builder of ["buildNativeProjectInEngine", "buildNpmEffectsInEngine", "buildPhpWasmInEngine"])
  {
    const callSites = frontDoor.split(`${builder}({`).slice(1).map(text => text.slice(0, text.indexOf("})")));
    assert.ok(callSites.length >= 2 && callSites.every(text => /\bcache\b/u.test(text)), `${builder} receives the cache policy at every call`);
  }
});

test("CPAN XS ships as source only when asked for explicitly", () => {
  assert.deepEqual(cpanXsPerls({}), ["perl"], "the host default still compiles prebuilt XS for perl on PATH");
  assert.deepEqual(cpanXsPerls({ LEAN_BRIDGE_PERLS: JSON.stringify(["/usr/bin/perl", "/opt/perl/bin/perl"]) }), ["/usr/bin/perl", "/opt/perl/bin/perl"]);
  assert.deepEqual(cpanXsPerls({ LEAN_BRIDGE_PERL_XS: "source-only" }), [], "the native engine asks for none");
  assert.throws(() => cpanXsPerls({ LEAN_BRIDGE_PERLS: "[]" }), /JSON array of interpreter paths/u, "an empty list is not a way to ask for source only");
  assert.throws(() => cpanXsPerls({ LEAN_BRIDGE_PERL_XS: "source-only", LEAN_BRIDGE_PERLS: "[\"perl\"]" }), /cannot be combined/u);
  assert.throws(() => cpanXsPerls({ LEAN_BRIDGE_PERL_XS: "none" }), /prebuilt or source-only/u);
});

test("a plain project runs the isolated Nix engine without copying bridge infrastructure", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-plain-build-"));
  const output = join(scratch, "result");
  const calls = [];
  const progress = [];
  const runner = {
    capture: async request => {
      if(request.command === "docker") throw unavailable("docker");
      if(request.args[0] === "--version") return { code: 0, stdout: "nix (Nix) 2.24.11\n", stderr: "" };
      calls.push(request);
      assert.equal(request.args.includes("run"), true);
      const value = flag => request.args[request.args.indexOf(flag) + 1];
      await executeComponentEngineRequest({
        requestPath: value("--request")
        , inputRoot: value("--component")
        , outputRoot: value("--output")
        , engineRoot: process.cwd()
        , backend: "native-nix-test-double"
      });
      return { code: 0, stdout: "", stderr: "" };
    }
  };
  try
{
    const result = await buildCanonicalProject({
      projectRoot: "tests/fixtures/onboarding/small"
      , engineRoot: process.cwd()
      , outputRoot: output
      , targets: ["npm"]
      , runner
      , environment: { LEAN_BRIDGE_BUILD_BACKEND: "nix" }
      , onProgress: event => progress.push(event)
    });
    assert.equal(result.backend, "nix");
    assert.equal(result.bundle.component, "onboarding-small@1.0.0");
    assert.equal(result.bundle.runtime.artifactIncluded, false);
    assert.deepEqual(result.targets, ["npm"]);
    assert.match(result.executionRequestSha256, /^[0-9a-f]{64}$/);
    assert.equal(calls.length, 1);
    assert.match(calls[0].args.find(argument => argument.includes("#component-build-engine")), /^git\+file:\/\/\/.*#component-build-engine$/);
    const requestPath = calls[0].args[calls[0].args.indexOf("--request") + 1];
    const componentPath = calls[0].args[calls[0].args.indexOf("--component") + 1];
    assert.notEqual(requestPath, componentPath);
    assert.deepEqual((await readdir(output)).sort(), ["bundle", "engine-execution-report.json", "engine-execution-request.json"]);
    assert.deepEqual(progress.map(item => `${item.phase}:${item.state}`), [
      "backend:started"
      , "backend:completed"
      , "prepare:started"
      , "prepare:completed"
      , "compile:started"
      , "compile:completed"
      , "validate:started"
      , "validate:completed"
    ]);
    assert.doesNotMatch(progress.map(item => item.message).join("\n"), /docker|nix|flake|image/i);
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("a plain project runs the same closed request through separate Docker mounts", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-plain-docker-build-"));
  const output = join(scratch, "result");
  const calls = [];
  const sourceForMount = (args, target) => {
    const mount = args.find(argument => argument.includes(`target=${target}`));
    assert.ok(mount, `missing mount ${target}`);
    return mount.match(/source=([^,]+)/)[1];
  };
  const runner = {
    capture: async request => {
      calls.push(request);
      if(request.command === "nix")
{
        if(request.args[0] === "--version") return { code: 0, stdout: "nix (Nix) 2.24.11\n", stderr: "" };
        const storePath = `/nix/store/${"a".repeat(32)}-lean-bridge-component-engine`;
        if(request.args.includes("build")) return { code: 0, stdout: `${storePath}\n`, stderr: "" };
        if(request.args.includes("copy"))
{
          const destination = request.args[request.args.indexOf("--to") + 1];
          assert.match(destination, /^local\?root=.*&require-sigs=false$/);
          const cacheRoot = destination.slice("local?root=".length).split("&")[0];
          const program = join(cacheRoot, storePath.slice(1), "bin/lean-bridge-component-engine");
          await mkdir(join(program, ".."), { recursive: true });
          await writeFile(program, "#!/bin/sh\n", { mode: 0o755 });
          return { code: 0, stdout: "", stderr: "" };
}
}
      if(request.args[0] === "info") return { code: 0, stdout: "24.0.9\n", stderr: "" };
      if(request.args[0] === "build") return { code: 0, stdout: "builder ready\n", stderr: "" };
      if(request.args[0] === "image") return {
        code: 0
        , stdout: `${reviewedBuilderRuntimeConfig}\n`
        , stderr: ""
      };
      if(request.args[0] === "run")
{
        const requestRoot = sourceForMount(request.args, "/workspace/request");
        const componentRoot = sourceForMount(request.args, "/workspace/component");
        const outputRoot = sourceForMount(request.args, "/workspace/output");
        await executeComponentEngineRequest({
          requestPath: join(requestRoot, "engine-execution-request.json")
          , inputRoot: componentRoot
          , outputRoot: join(outputRoot, "execution")
          , engineRoot: process.cwd()
          , backend: "docker-nix"
        });
        return { code: 0, stdout: "", stderr: "" };
}
      throw new Error(`unexpected command: ${request.command} ${request.args.join(" ")}`);
    }
  };
  try
{
    const result = await buildCanonicalProject({
      projectRoot: "tests/fixtures/onboarding/small"
      , engineRoot: process.cwd()
      , outputRoot: output
      , targets: ["npm"]
      , runner
      , environment: {
        LEAN_BRIDGE_BUILD_BACKEND: "docker"
        , LEAN_BRIDGE_DOCKER_NIX_CACHE_ROOT: join(scratch, "cache")
      }
    });
    assert.equal(result.backend, "docker");
    assert.equal(result.bundle.component, "onboarding-small@1.0.0");
    const realize = calls.find(call => call.command === "nix" && call.args.includes("build"));
    assert.ok(realize.args.includes("--no-link"));
    assert.ok(realize.args.includes("--print-out-paths"));
    assert.match(realize.args.find(argument => argument.includes("#component-build-engine")), /^git\+file:\/\/\/.*#component-build-engine$/);
    const copy = calls.find(call => call.command === "nix" && call.args.includes("copy"));
    assert.ok(calls.indexOf(realize) < calls.indexOf(copy));
    const run = calls.find(call => call.args[0] === "run");
		const imageBuild = calls.find(call => call.args[0] === "build");
		assert.equal(imageBuild.outputPolicy, "bounded-tail");
		assert.equal(imageBuild.maximumOutputBytes, 1024 * 1024);
    const capturedComponent = sourceForMount(run.args, "/workspace/component");
    assert.ok(capturedComponent.startsWith(join(await realpath(tmpdir()), ".lean-bridge-component-work-")));
    assert.ok(!capturedComponent.startsWith(`${scratch}/`));
    await assert.rejects(access(capturedComponent), { code: "ENOENT" });
    assert.ok(run.args.some(argument => argument.endsWith("target=/workspace/engine,readonly")));
    assert.ok(run.args.some(argument => argument.endsWith("target=/workspace/component,readonly")));
    assert.ok(run.args.some(argument => argument.endsWith("target=/workspace/request,readonly")));
    assert.ok(run.args.some(argument => argument.endsWith("target=/workspace/output")));
    assert.ok(run.args.some(argument => argument.endsWith("target=/nix/store,readonly")));
    assert.ok(run.args.some(argument => argument.startsWith("LEAN_BRIDGE_ENGINE_PROGRAM=/nix/store/")));
    assert.equal(run.args.at(-1), "component");
    const [executionRequest, executionReport] = await Promise.all([
      readFile(join(output, "engine-execution-request.json"), "utf8").then(JSON.parse)
      , readFile(join(output, "engine-execution-report.json"), "utf8").then(JSON.parse)
    ]);
    assert.equal(executionReport.backend, "docker-nix");
    assert.equal(executionReport.engineIdentitySha256, executionRequest.engine.identitySha256);
    assert.equal(executionReport.inputClosureSha256, executionRequest.component.inputClosureSha256);
    calls.length = 0;
    const userCache = join(scratch, "user-cache");
    const staging = join(scratch, "custom-staging");
    await buildCanonicalProject({
      projectRoot: "tests/fixtures/onboarding/small"
      , engineRoot: process.cwd()
      , outputRoot: join(scratch, "user-cache-result")
      , targets: ["npm"]
      , runner
      , environment: {
        LEAN_BRIDGE_BUILD_BACKEND: "docker"
        , XDG_CACHE_HOME: userCache
        , LEAN_BRIDGE_DOCKER_STAGING_ROOT: staging
      }
    });
    const userCopy = calls.find(call => call.command === "nix" && call.args.includes("copy"));
    assert.equal(userCopy.args[userCopy.args.indexOf("--to") + 1], `local?root=${join(userCache, "lean-bridge", "docker-nix")}&require-sigs=false`);
    const stagedRun = calls.find(call => call.args[0] === "run");
    assert.ok(sourceForMount(stagedRun.args, "/workspace/component").startsWith(join(staging, ".lean-bridge-component-work-")));
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("npm packages with IO, host imports, or threaded tasks build in the npm effects engine", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-npm-effects-engine-"));
  try
{
    const project = join(scratch, "project"), runtime = join(scratch, "runtime");
    await cp("tests/fixtures/javascript-host-meter", project, { recursive: true });
    await mkdir(runtime);
    await writeFile(join(runtime, "main.mjs"), "export default {};\n");
    await writeFile(join(runtime, "main.wasm"), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
    const calls = [];
    let staged = null;
    const runner = { capture: async request => {
      calls.push(request);
      if(request.command === "docker" && request.args[0] === "run")
      {
        // The shared runtime arrives beside the request, pinned by hash, on a read-only mount.
        const mount = request.args.find(argument => argument.endsWith(",target=/workspace/request,readonly"));
        const directory = /source=([^,]+)/.exec(mount)[1];
        const [name] = (await readdir(directory)).filter(entry => entry.endsWith(".json"));
        staged = { request: JSON.parse(await readFile(join(directory, name), "utf8")), files: (await readdir(join(directory, "runtime")).catch(() => [])).sort() };
        throw Object.assign(new Error("engine stopped by the test"), { code: "test-stop" });
      }
      if(request.command === "docker") return { code: 0, stdout: "24.0.9\n", stderr: "" };
      throw unavailable(request.command);
    } };
    const image = `lean-bridge-builder@sha256:${"a".repeat(64)}`;
    const output = join(scratch, "result");
    await assert.rejects(buildCanonicalProject({ projectRoot: project, outputRoot: output, runner, environment: { LEAN_BRIDGE_BUILDER_IMAGE: image, LEAN_BRIDGE_RUNTIME_ROOT: runtime }, targets: ["npm"] }));
    const docker = calls.find(call => call.command === "docker" && call.args[0] === "run");
    assert.ok(docker, "the npm effects build ran through Docker");
    assert.ok(docker.args.includes("LEAN_BRIDGE_ENGINE_OUTPUT=npm-effects-build-engine"));
    assert.deepEqual(staged.files, ["main.mjs", "main.wasm"]);
    assert.deepEqual(staged.request.runtime, {
      mainModuleSha256: sha256(await readFile(join(runtime, "main.mjs")))
      , mainWasmSha256: sha256(await readFile(join(runtime, "main.wasm")))
    });
    assert.ok(docker.args.some(argument => argument.endsWith(",target=/workspace/component,readonly")), "the source is mounted read-only");
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");

    // A threaded project builds in the same engine, whose flake supplies its own threaded SDK.
    calls.length = 0;
    staged = null;
    const threaded = join(scratch, "threaded");
    await cp("tests/fixtures/javascript-wasm-retained-tasks", threaded, { recursive: true });
    await assert.rejects(buildCanonicalProject({ projectRoot: threaded, outputRoot: join(scratch, "threaded-result"), runner, environment: { LEAN_BRIDGE_BUILDER_IMAGE: image, LEAN_BRIDGE_RUNTIME_ROOT: runtime }, targets: ["npm"] }));
    const threadedRun = calls.find(call => call.command === "docker" && call.args[0] === "run");
    assert.ok(threadedRun?.args.includes("LEAN_BRIDGE_ENGINE_OUTPUT=npm-effects-build-engine"), "the threaded build ran through the npm effects engine");
    assert.equal(staged.request.kind, "lean-bridge-npm-effects-build-request");
    assert.equal(staged.request.runtime, null, "a threaded request pins no prepared runtime");
    assert.deepEqual(staged.files, [], "and stages none");
    await assert.rejects(access(join(scratch, "threaded-result"), constants.F_OK), error => error.code === "ENOENT");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("the npm effects engine boundary holds its entry script's import closure inside the CLI package", async () => {
  const { includedFiles } = JSON.parse(await readFile("nix/npm-effects-engine-source-boundary.json", "utf8"));
  const cli = new Set(JSON.parse(await readFile("config/cli-package.v1.json", "utf8")).files);
  const included = new Set(includedFiles);
  assert.deepEqual(includedFiles, [...included].sort(), "sorted and unique");
  assert.deepEqual(includedFiles.filter(path => !cli.has(path)), [], "an installed CLI ships every file the engine reads");
  const queue = ["scripts/run-npm-effects-engine.mjs"], seen = new Set();
  while(queue.length)
{
    const path = queue.pop();
    if(seen.has(path)) continue;
    seen.add(path);
    assert.ok(included.has(path), `${path} is reached but not in the boundary`);
    if(!path.endsWith(".mjs")) continue;
    const source = await readFile(path, "utf8");
    // Generated code also contains import text; only files that exist are dependencies.
    for(const match of source.matchAll(/(?:from|import\()\s*["'](\.{1,2}\/[^"']+\.m?js)["']/g))
    {
      const target = relative(process.cwd(), resolve(dirname(path), match[1]));
      if(await access(target, constants.F_OK).then(() => true, () => false)) queue.push(target);
    }
}
  for(const notice of [...cli].filter(path => path.startsWith("notices/runtime/"))) assert.ok(included.has(notice), notice);
  // The compiler's Lean runtime and the packaged runtime stay separate variables in the engine.
  const flake = await readFile("flake.nix", "utf8");
  const engine = flake.slice(flake.indexOf("npm-effects-build-engine = let"), flake.indexOf("run-npm-effects-engine.mjs"));
  assert.match(engine, /LEAN_BRIDGE_JS_TARGET_RUNTIME='\$\{component-runtime\}'/);
  assert.doesNotMatch(engine, /LEAN_BRIDGE_RUNTIME_ROOT/);
  const script = await readFile("scripts/run-npm-effects-engine.mjs", "utf8");
  assert.match(script, /if\(!process\.env\.LEAN_BRIDGE_JS_TARGET_RUNTIME\)/);
  assert.match(script, /if\(process\.env\.LEAN_BRIDGE_RUNTIME_ROOT !== undefined\)/);
  // The engine's threaded SDK is the flake's own, built with the same Emscripten.
  assert.match(engine, /LEAN_BRIDGE_JS_TASK_INPUTS='\$\{task-sdk\}'/);
  // Files the build reads by path rather than by import.
  for(const path of ["src/build/ResolveLakeWorkspace.lean", "src/analyze/NativeExports.lean"]) assert.ok(included.has(path), path);
});

test("the reviewed Debian builder contains Nix, not a second compiler policy", async () => {
  const { manifest } = await readBuilderManifest(process.cwd());
  const dockerfile = await readFile("containers/builder/Dockerfile", "utf8");
  const entrypoint = await readFile("containers/builder/entrypoint.sh", "utf8");
  const flake = await readFile("flake.nix", "utf8");
  assert.equal(manifest.image.publicationStatus, "local-reproducible");
  assert.equal(manifest.image.publishedReference, null);
  assert.deepEqual(manifest.bases.map(item => item.role).sort(), ["nix-store", "runtime"]);
  assert.equal((dockerfile.match(/^FROM /gm) ?? []).length, 2);
  assert.doesNotMatch(dockerfile, /Lean 4|Emscripten|libuv|npm|PyPI|Cargo/);
  assert.match(entrypoint, /#universal-release-bundle/);
  assert.match(entrypoint, /#release-rehearsal/);
  // Component mode runs one of a closed set of engine outputs; anything else stops.
  assert.match(entrypoint, /case "\$engine_output" in\n\s+component-build-engine\|native-build-engine\|native-build-engine-managed\|native-build-engine-jvm\|native-build-engine-rust\|native-build-engine-wit\|native-build-engine-full\|npm-effects-build-engine\|php-wasm-build-engine\) ;;\n\s+\*\)\n\s+echo "error: unknown engine output/);
  assert.match(entrypoint, /"\$engine_flake#\$engine_output"/);
  assert.match(entrypoint, /\/workspace\/component/);
  assert.match(entrypoint, /\/workspace\/request/);
  assert.match(entrypoint, /git config --global --add safe\.directory "\$1"/);
  assert.match(entrypoint, /trust_source_repository "\$engine_root"/);
  assert.match(entrypoint, /trust_source_repository "\$source_root"/);
  assert.doesNotMatch(entrypoint, /export GIT_CONFIG_COUNT|safe\.directory ['"]?\*/);
  assert.doesNotMatch(entrypoint, /build-lean|emcc|lake build/);
  assert.match(flake, /component-build-engine = pkgs\.writeShellApplication[\s\S]*runtimeInputs = \[ pkgs\.coreutils pkgs\.nodejs_22 pkgs\.python3 \]/);
  const schema = JSON.parse(await readFile("schema/builder-manifest.schema.json", "utf8"));
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.image.additionalProperties, false);
  assert.equal(schema.properties.execution.additionalProperties, false);
});

test("Docker orchestration returns one validated bundle and package projection closure", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-build-docker-"));
  const output = join(scratch, "result");
  const ineligibleOutput = join(scratch, "ineligible");
  const calls = [];
  const progress = [];
  const runner = {
    capture: async request => {
      calls.push({
			command: request.command, args: [...request.args]
			, outputPolicy: request.outputPolicy
			, maximumOutputBytes: request.maximumOutputBytes
      });
      if(request.command === "nix") throw unavailable("nix");
      if(request.args[0] === "info") return { code: 0, stdout: "24.0.9\n", stderr: "" };
      if(request.args[0] === "build") return { code: 0, stdout: "builder ready\n", stderr: "" };
      if(request.args[0] === "image") return {
        code: 0
        , stdout: `${reviewedBuilderRuntimeConfig}\n`
        , stderr: ""
      };
      if(request.args[0] === "run")
{
        const mount = request.args.find(item => item.includes("target=/workspace/output"));
        const staging = mount.match(/source=(.*),target=\/workspace\/output/)[1];
        await buildUniversalReleaseBundle({
          projectRoot: process.cwd()
          , coreRoot: "build/lean-link-spike"
          , outputRoot: join(staging, "bundle")
          , revision: "0".repeat(40)
          , sourceDateEpoch: 1786261809
          , builder: "docker-test-double"
        });
        await rehearseRelease({ bundleRoot: join(staging, "bundle"), outputRoot: join(staging, "packages") });
        await writeFile(join(staging, "build-report.json"), canonicalJson({
          schemaVersion: 1
          , backend: "docker-nix"
          , builder: "test-double"
          , bundleStorePath: "/nix/store/test-bundle"
          , packagesStorePath: "/nix/store/test-packages"
          , bundlePath: "bundle"
          , packagesPath: "packages"
          , flakeOutputs: ["universal-release-bundle", "release-rehearsal"]
          , sourceReadOnly: true
          , componentBinariesRebuiltByProjection: false
        }));
        return { code: 0, stdout: "", stderr: "" };
}
      throw new Error(`unexpected command: ${request.command} ${request.args.join(" ")}`);
    }
  };
  try
{
    const result = await buildCanonicalProject({
      projectRoot: process.cwd(), outputRoot: output, runner, environment: {}
      , targets: ["npm"]
      , cache: { policy: "refresh", directory: null }
      , onProgress: event => progress.push(event)
    });
    assert.equal(result.backend, "docker");
    assert.equal(result.bundle.component, "poc/lean-alpha@0.0.0");
    assert.equal(result.packages.ready, 1);
    assert.equal(result.packages.omitted, 8);
    assert.deepEqual(result.packages.selected.map(item => item.ecosystem), ["npm"]);
    assert.deepEqual(result.cache, { policy: "refresh", directory: null });
    assert.equal(result.sourceReadOnly, true);
    assert.equal(result.componentBinariesRebuiltByProjection, false);
    assert.ok(calls.some(call => call.args.includes("--pull")));
    assert.ok(calls.some(call => call.args.includes("--no-cache")));
		const boundedCalls = calls.filter(item => ["build", "run"]
			.includes(item.args[0]));
		for(const call of boundedCalls)
		{
      assert.equal(call.outputPolicy, "bounded-tail");
      assert.equal(call.maximumOutputBytes, 1024 * 1024);
		}
    assert.deepEqual(progress.map(item => `${item.phase}:${item.state}`), [
      "backend:started"
      , "backend:completed"
      , "compile:started"
      , "compile:completed"
      , "validate:started"
      , "validate:completed"
    ]);
    const run = calls.find(call => call.args[0] === "run");
    assert.ok(run.args.some(item => item.endsWith("target=/workspace/source,readonly")));
    assert.deepEqual(JSON.parse(await readFile(join(output, "build-report.json"), "utf8")).flakeOutputs, [
      "universal-release-bundle", "release-rehearsal"
    ]);
    await assert.rejects(
      buildCanonicalProject({
        projectRoot: process.cwd()
        , outputRoot: ineligibleOutput
        , runner
        , environment: {}
        , targets: ["pypi"]
      }),
      error => error instanceof CanonicalBuildError && error.code === "package-target-ineligible" && /native component library/.test(error.hint),
    );
    await assert.rejects(access(ineligibleOutput, constants.F_OK), error => error.code === "ENOENT");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("the process runner terminates a spawned build when cancellation is requested", async () => {
  const cancellation = new AbortController();
  const running = processBuildRunner.capture({
    command: process.execPath
    , args: ["-e", "setInterval(() => {}, 1000)"]
    , cwd: process.cwd()
    , signal: cancellation.signal
  });
  setTimeout(() => cancellation.abort(new Error("cancelled by test")), 25);
  await assert.rejects(
    running,
    error => error instanceof CanonicalBuildError && error.code === "build-cancelled" && /cancelled by test/.test(error.message),
  );
});

test("native Nix accepts only a private store beside generated build staging", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-native-store-"));
  const output = join(scratch, "result");
  const privateStore = join(scratch, "private-nix-store");
  const calls = [];
  const runner = {
    capture: async request => {
      if(request.command === "docker") throw unavailable("docker");
      if(request.args[0] === "--version") return { code: 0, stdout: "nix (Nix) 2.8.0\n", stderr: "" };
      calls.push(request);
      const error = new Error("stop after observing isolated store arguments");
      error.code = "test-stop";
      throw error;
    }
  };
  try
{
    await assert.rejects(
      buildCanonicalProject({
        projectRoot: process.cwd()
        , outputRoot: output
        , runner
        , environment: {
          LEAN_BRIDGE_BUILD_BACKEND: "nix"
          , LEAN_BRIDGE_NIX_STORE: privateStore
        }
      }),
      error => error.code === "test-stop",
    );
    assert.equal(calls.length, 1);
    assert.ok(calls[0].args.includes("--store"));
    assert.ok(calls[0].args.includes(`local?root=${privateStore}`));
    await assert.rejects(access(output, constants.F_OK), error => error.code === "ENOENT");
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

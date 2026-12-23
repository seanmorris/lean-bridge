/**
 * Tests the component reproducibility gate behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";

import { runComponentReproducibilityGate } from "../src/release/component-reproducibility-gate.mjs";
import { assertIsolatedBuilds } from "../src/release/component-publication.mjs";
import { runPackageSetReproducibilityGate } from "../src/release/package-set-reproducibility-gate.mjs";
import { copyPackageSetHandoff, createPackageSetHandoff } from "./helpers/package-set.mjs";
import { ReproducibilityGateError } from "../src/release/reproducibility-gate.mjs";

const hash = character => character.repeat(64);

const fixture = async () => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-component-gate-test-"));
	const project = join(root, "project");
	const runtime = join(root, "runtime");
	await Promise.all([mkdir(project), mkdir(runtime)]);
	await Promise.all([
		writeFile(join(runtime, "main.mjs"), "export default {};\n")
		, writeFile(join(runtime, "main.wasm"), Buffer.from([0, 97, 115, 109]))
	]);
	return { root, project, runtime, output: join(root, "gate") };
};

const sourcePreparer = async ({ projectRoot }) => ({
	roots: [projectRoot, projectRoot]
	, source: {
		repository: "https://example.invalid/plain-lean-project.git"
		, projectPath: "."
		, revision: hash("1").slice(0, 40)
		, tree: hash("2").slice(0, 40)
	}
});

const fakeBuild = async ({ outputRoot }) => {
	await mkdir(join(outputRoot, "bundle"), { recursive: true });
	await writeFile(join(outputRoot, "bundle", "component.wasm"), Buffer.from([0, 97, 115, 109, 1]));
	return {
		backend: "test"
		, engineIdentitySha256: hash("3")
		, builder: { mode: "isolated", routes: ["primitive-npm"], identity: null, run: { transport: "nix" } }
	};
};
const hostBuild = async options => ({ ...await fakeBuild(options), builder: { mode: "host", routes: ["owned-npm"], identity: null, run: { transport: "host" } } });

const fakePackage = difference => {
	let call = 0;
	return async ({ outputRoot }) => {
		call += 1;
		await mkdir(outputRoot, { recursive: true });
		await Promise.all([
			writeFile(join(outputRoot, "runtime.tgz"), "runtime")
			, writeFile(join(outputRoot, "component.tgz"), difference && call === 2 ? "changed" : "component")
			, writeFile(join(outputRoot, "component-package-receipt.json"), "{}\n")
		]);
		return {
			output: outputRoot
			, report: {
				component: { id: "plain@1.0.0", name: "plain", version: "1.0.0" }
				, componentIdentitySha256: hash("4")
				, runtime: { package: "@lean-bridge/runtime@1.0.0", archive: "runtime.tgz", sha256: hash("5") }
				, package: { package: "plain@1.0.0", archive: "component.tgz", sha256: hash("6") }
			}
		};
	};
};

const verifyReceipt = async () => ({
	verified: true
	, component: "plain@1.0.0"
	, receiptSha256: hash("7")
	, componentIdentitySha256: hash("4")
	, runtime: "@lean-bridge/runtime@1.0.0"
	, package: "plain@1.0.0"
});

test("a plain component dry run emits an installable byte-identical release", async () => {
  const item = await fixture();
  try
{
    const result = await runComponentReproducibilityGate({
      projectRoot: item.project
      , engineRoot: item.root
      , outputRoot: item.output
      , environment: { LEAN_BRIDGE_RUNTIME_ROOT: item.runtime }
      , build: fakeBuild
      , packageComponent: fakePackage(false)
      , verifyReceipt
      , writePublication: async ({ gateRoot }) => {
        const manifest = { schemaVersion: 2, kind: "lean-bridge-component-publish-plan", targets: [{ coordinate: "plain@1.0.0" }], policy: { externalRegistryWritesPerformed: false } };
        const source = canonicalJson(manifest);
        await writeFile(join(gateRoot, "publish-manifest.json"), source);
        return { manifest, manifestSha256: sha256(source) };
      }
      , sourcePreparer
      , now: () => 0
      , targets: ["npm"]
    });
    assert.equal(result.kind, "lean-bridge-component-reproducibility-gate");
    assert.equal(result.result, "passed");
    assert.equal(result.externalRegistryWrites, false);
    assert.equal(result.receipt.verified, true);
    const report = JSON.parse(await readFile(result.report, "utf8"));
    const manifest = JSON.parse(await readFile(result.publishManifest, "utf8"));
    assert.equal(report.result, "passed");
    assert.equal(report.builds.length, 2);
    assert.deepEqual(report.builds.map(build => build.builder), [{ mode: "isolated", transport: "nix" }, { mode: "isolated", transport: "nix" }]);
    // Publication accepts these builds, and refuses a report from before builder modes were recorded.
    assertIsolatedBuilds(report.builds);
    assert.throws(() => assertIsolatedBuilds(report.builds.map(build => Object.fromEntries(Object.entries(build).filter(([key]) => key !== "builder")))), /Docker or Nix/);
    assert.throws(() => assertIsolatedBuilds(report.builds.map(build => ({ ...build, builder: { mode: "host", transport: "host" } }))), /Docker or Nix/);
    assert.equal(report.differences.length, 0);
    assert.equal(manifest.kind, "lean-bridge-component-publish-plan");
    assert.equal(manifest.targets[0].coordinate, "plain@1.0.0");
    assert.equal(manifest.policy.externalRegistryWritesPerformed, false);
} finally
{
    await rm(item.root, { recursive: true, force: true });
}
});

test("a host build is never published, even when two host builds would match", async () => {
  for(const build of [hostBuild, async options => { const result = await fakeBuild(options); delete result.builder; return result; }])
  {
    const item = await fixture();
    let packaged = 0;
    try
{
      await assert.rejects(
        runComponentReproducibilityGate({
          projectRoot: item.project
          , engineRoot: item.root
          , outputRoot: item.output
          , environment: { LEAN_BRIDGE_RUNTIME_ROOT: item.runtime }
          , build
          , packageComponent: async options => { packaged += 1; return fakePackage(false)(options); }
          , verifyReceipt
          , sourcePreparer
          , now: () => 0
          , targets: ["npm"]
        }),
        error => error instanceof ReproducibilityGateError && error.code === "host-build-not-publishable" && /LEAN_BRIDGE_BUILD_BACKEND/.test(error.hint),
      );
      assert.equal(packaged, 0, "nothing is packaged, compared, or authorized");
} finally
{
      await rm(item.root, { recursive: true, force: true });
}
  }
});

test("an explicit host backend is refused before any checkout, build, or output", async () => {
  const item = await fixture();
  const calls = [];
  const spy = name => async () => { calls.push(name); throw new Error(`${name} must not run`); };
  const environment = { LEAN_BRIDGE_BUILD_BACKEND: "host", LEAN_BRIDGE_RUNTIME_ROOT: item.runtime };
  const common = { projectRoot: item.project, outputRoot: item.output, environment, now: () => 0 };
  common.build = spy("build");
  common.sourcePreparer = spy("sourcePreparer");
  try
  {
    for(const [gate, options] of [[runComponentReproducibilityGate, { engineRoot: item.root, targets: ["npm"] }], [runPackageSetReproducibilityGate, { targets: ["c", "pypi"] }]])
    {
      await assert.rejects(gate({ ...common, ...options }), error => error instanceof ReproducibilityGateError
        && error.code === "host-build-not-publishable" && /local work only/.test(error.message) && /LEAN_BRIDGE_BUILD_BACKEND/.test(error.hint));
      await assert.rejects(readFile(join(item.output, "evidence", "reproducibility.json")), { code: "ENOENT" });
    }
    assert.deepEqual(calls, [], "no checkout or build ran");
    assert.deepEqual((await readdir(item.root)).sort(), ["project", "runtime"], "no gate output or scratch was created");
  } finally
  {
    await rm(item.root, { recursive: true, force: true });
  }
});

test("a package byte difference blocks component publication with retained evidence", async () => {
  const item = await fixture();
  try
{
    await assert.rejects(
      runComponentReproducibilityGate({
        projectRoot: item.project
        , engineRoot: item.root
        , outputRoot: item.output
        , environment: { LEAN_BRIDGE_RUNTIME_ROOT: item.runtime }
        , build: fakeBuild
        , packageComponent: fakePackage(true)
        , verifyReceipt
        , sourcePreparer
        , now: () => 0
        , targets: ["npm"]
      }),
      error => error instanceof ReproducibilityGateError && error.code === "release-not-reproducible",
    );
    const report = JSON.parse(await readFile(join(item.output, "evidence", "reproducibility.json"), "utf8"));
    assert.equal(report.result, "failed");
    assert.equal(report.failure.code, "release-not-reproducible");
    assert.equal(report.differences.length, 1);
} finally
{
    await rm(item.root, { recursive: true, force: true });
}
});

test("a package set is reproduced twice in Docker or Nix and handed off as exact bytes", async t => {
  const handoff = await createPackageSetHandoff(t);
  const targets = [...new Set(handoff.receipt.packages.map(pkg => pkg.target))].sort();
  const isolated = { mode: "isolated", routes: ["native-engine"], identity: { mode: "isolated", definition: { outputs: ["native-build-engine-full"] } }, run: { transport: "docker" } };
  const build = (builder, change = null) => async ({ outputRoot }) => {
    await copyPackageSetHandoff(handoff.root, outputRoot);
    if(change) await change(outputRoot);
    return { backend: "docker-nix", builder };
  };
  const run = async (options, output) => runPackageSetReproducibilityGate({
    projectRoot: handoff.root
    , outputRoot: output
    , sourcePreparer
    , now: () => 0
    , targets
    , ...options
  });

  const passed = await run({ build: build(isolated) }, join(handoff.root, "..", `gate-pass-${process.pid}`));
  t.after(() => rm(passed.output, { recursive: true, force: true }));
  assert.equal(passed.result, "passed");
  assert.equal(passed.externalRegistryWrites, false);
  const report = JSON.parse(await readFile(passed.report, "utf8"));
  assert.equal(report.kind, "lean-bridge-package-set-reproducibility-report");
  const recorded = { mode: "isolated", transport: "docker", outputs: ["native-build-engine-full"] };
  assert.deepEqual(report.builds.map(item => item.builder), [recorded, recorded]);
  const authorization = JSON.parse(await readFile(passed.authorization, "utf8"));
  assert.equal(authorization.kind, "lean-bridge-package-set-authorization");
  assert.equal(authorization.handoff, "manual");
  assert.equal(authorization.candidate.inventorySha256, report.candidate.inventorySha256);
  assert.equal(authorization.reportSha256, sha256(await readFile(passed.report)));
  assert.equal(await readFile(join(passed.release, "package-set-receipt.json"), "utf8"), await readFile(handoff.receiptPath, "utf8"));

  // A host build stops before comparison, and a byte difference is reported, not authorized.
  const hostOutput = join(handoff.root, "..", `gate-host-${process.pid}`);
  t.after(() => rm(hostOutput, { recursive: true, force: true }));
  await assert.rejects(run({ build: build({ ...isolated, mode: "host", identity: null }) }, hostOutput), error => error.code === "host-build-not-publishable");
  let builds = 0;
  const drift = async root => { builds += 1; if(builds === 2) await writeFile(join(root, "builder-identity.json"), "drift\n"); };
  const driftOutput = join(handoff.root, "..", `gate-drift-${process.pid}`);
  t.after(() => rm(driftOutput, { recursive: true, force: true }));
  await assert.rejects(run({ build: build(isolated, drift) }, driftOutput), error => error.code === "release-not-reproducible");
  const failed = JSON.parse(await readFile(join(driftOutput, "evidence", "reproducibility.json"), "utf8"));
  assert.equal(failed.result, "failed");
  assert.deepEqual(failed.differences.map(item => item.path), ["builder-identity.json"]);
  await assert.rejects(readFile(join(driftOutput, "release-authorization.json")), error => error.code === "ENOENT");

  // npm packages with effects embed the CLI's prepared runtime: both builds record its pinned
  // hashes, and two builds that embedded different runtimes are never authorized.
  const runtime = { mainModuleSha256: "a".repeat(64), mainWasmSha256: "b".repeat(64) };
  const withRuntime = (pinned, change = null) => async options => ({ ...await build(isolated, change)(options), sharedRuntime: pinned(options) });
  const runtimeOutput = join(handoff.root, "..", `gate-runtime-${process.pid}`);
  t.after(() => rm(runtimeOutput, { recursive: true, force: true }));
  const effects = await run({ build: withRuntime(() => runtime) }, runtimeOutput);
  const effectsReport = JSON.parse(await readFile(effects.report, "utf8"));
  assert.deepEqual(effectsReport.builds.map(item => item.sharedRuntime), [runtime, runtime]);
  assert.deepEqual(JSON.parse(await readFile(effects.authorization, "utf8")).builds.map(item => item.sharedRuntime), [runtime, runtime]);
  assert.deepEqual(report.builds.map(item => item.sharedRuntime), [null, null], "a set without effects records no runtime");
  assert.deepEqual(report.builds.map(item => item.phpWasmInputs), [null, null], "a set without PHP-Wasm records no compiler inputs");
  // PHP-Wasm packages record the compiler input identity both builds used, and must agree.
  const phpInputs = identity => async options => ({ ...await build(isolated)(options), phpWasmInputs: { identity } });
  const phpOutput = join(handoff.root, "..", `gate-php-${process.pid}`);
  t.after(() => rm(phpOutput, { recursive: true, force: true }));
  const php = JSON.parse(await readFile((await run({ build: phpInputs("d".repeat(64)) }, phpOutput)).report, "utf8"));
  assert.deepEqual(php.builds.map(item => item.phpWasmInputs.identity), ["d".repeat(64), "d".repeat(64)]);
  let phpBuilds = 0;
  const phpDriftOutput = join(handoff.root, "..", `gate-php-drift-${process.pid}`);
  t.after(() => rm(phpDriftOutput, { recursive: true, force: true }));
  await assert.rejects(run({ build: async options => phpInputs((phpBuilds += 1) === 1 ? "d".repeat(64) : "e".repeat(64))(options) }, phpDriftOutput),
    error => error.code === "php-wasm-inputs-drift");
  await assert.rejects(readFile(join(phpDriftOutput, "release-authorization.json")), error => error.code === "ENOENT");
  let pinned = 0;
  const runtimeDriftOutput = join(handoff.root, "..", `gate-runtime-drift-${process.pid}`);
  t.after(() => rm(runtimeDriftOutput, { recursive: true, force: true }));
  await assert.rejects(run({ build: withRuntime(() => (pinned += 1) === 1 ? runtime : { ...runtime, mainWasmSha256: "c".repeat(64) }) }, runtimeDriftOutput),
    error => error.code === "shared-runtime-drift");
  const runtimeDrift = JSON.parse(await readFile(join(runtimeDriftOutput, "evidence", "reproducibility.json"), "utf8"));
  assert.equal(runtimeDrift.failure.code, "shared-runtime-drift");
  assert.deepEqual(runtimeDrift.builds.map(item => item.sharedRuntime.mainWasmSha256), ["b".repeat(64), "c".repeat(64)]);
  await assert.rejects(readFile(join(runtimeDriftOutput, "release-authorization.json")), error => error.code === "ENOENT");
});

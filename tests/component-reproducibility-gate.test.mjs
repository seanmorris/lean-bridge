/**
 * Tests the component reproducibility gate behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";

import { runComponentReproducibilityGate } from "../src/release/component-reproducibility-gate.mjs";
import { assertIsolatedBuilds } from "../src/release/component-publication.mjs";
import { runPackageSetReproducibilityGate } from "../src/release/package-set-reproducibility-gate.mjs";
import { copyPackageSetHandoff, createPackageSetHandoff } from "./helpers/package-set.mjs";
import { ReproducibilityGateError } from "../src/release/reproducibility-gate.mjs";
import { buildCanonicalProject } from "../src/build/canonical-build.mjs";
import { openStagedLakeCapture, prepareLakeDependencySnapshot } from "../src/build/lake-dependency-snapshot.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { processBuildRunner } from "../src/build/process-runner.mjs";
import { runSelectedReproducibilityGate } from "../src/cli/commands.mjs";
import { writePackageSetReceipt } from "../src/release/package-set-receipt.mjs";
import { lakeGit, lakeWorkspaceFixture, saveLakeFile } from "./helpers/lake-workspace.mjs";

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
  // A combined set names each member's transport, and carries its PHP-Wasm member's inputs the
  // same way, so two sets whose members used different inputs are not authorized either.
  const members = [{ targets: ["php-native"], transport: "docker" }, { targets: ["php-wasm"], transport: "docker" }];
  const combined = identity => async options => ({
    ...await build({ ...isolated, routes: ["native-engine", "php-wasm"], run: { transport: "docker", members } })(options)
    , members: [{ targets: ["php-native"], backend: "docker-nix" }, { targets: ["php-wasm"], backend: "docker-nix", phpWasmInputs: { identity } }]
    , phpWasmInputs: { identity }
  });
  const combinedOutput = join(handoff.root, "..", `gate-combined-${process.pid}`);
  t.after(() => rm(combinedOutput, { recursive: true, force: true }));
  const combinedReport = JSON.parse(await readFile((await run({ build: combined("d".repeat(64)) }, combinedOutput)).report, "utf8"));
  assert.deepEqual(combinedReport.builds.map(item => item.builder.members), [members, members]);
  assert.deepEqual(combinedReport.builds.map(item => item.phpWasmInputs.identity), ["d".repeat(64), "d".repeat(64)]);
  assert.ok(!("members" in report.builds[0].builder), "a single build records no members");
  let combinedBuilds = 0;
  const combinedDriftOutput = join(handoff.root, "..", `gate-combined-drift-${process.pid}`);
  t.after(() => rm(combinedDriftOutput, { recursive: true, force: true }));
  await assert.rejects(run({ build: async options => combined((combinedBuilds += 1) === 1 ? "d".repeat(64) : "e".repeat(64))(options) }, combinedDriftOutput),
    error => error.code === "php-wasm-inputs-drift");
  await assert.rejects(readFile(join(combinedDriftOutput, "release-authorization.json")), error => error.code === "ENOENT");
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

test("both clean builds of a package set get the locked dependencies from the gate's one capture", async t => {
  // An ordinary project with a path dependency beside it and a Git dependency cached under `.lake`.
  // Git ignores the cache, so neither dependency exists in a clean checkout of the project.
  const context = await lakeWorkspaceFixture(t);
  const { root, cached, local, names, directory } = context;
  const configuration = JSON.parse(await readFile(join(root, "lean-bridge.exports.json"), "utf8"));
  configuration.targets = { pypi: { name: "shop", version: "1.0.0" } };
  await saveLakeFile(root, "lean-bridge.exports.json", JSON.stringify(configuration));
  await saveLakeFile(root, ".gitignore", ".lake/\nbuild/\n");
  await lakeGit(root, "init", "--quiet");
  await lakeGit(root, "add", ".");
  await lakeGit(root, "commit", "--quiet", "-m", "Release candidate");
  assert.equal(await lakeGit(root, "status", "--porcelain", "--untracked-files=all"), "");
  const dependency = join(cached, `lib/${names.remote}.lean`);
  const pinned = await readFile(dependency, "utf8");
  const authored = await prepareLakeDependencySnapshot({ projectRoot: root, includeProject: true });
  // The package set the stand-in engine returns: one inert Python archive under a real receipt.
  const handoff = { root: join(directory, "engine-result") };
  const archive = Buffer.from("Inert receipt-test bytes, not an installable package\n");
  await saveLakeFile(handoff.root, "archives/pypi/shop-0.fixture", archive);
  await writePackageSetReceipt({
    root: handoff.root
    , component: { id: "shop@1.0.0", name: "shop", version: "1.0.0" }
    , source: { treeSha256: "9".repeat(64) }
    , profiles: [{ id: "native-library-v1", bindingIrSha256: "2".repeat(64), runtimeIdentity: "5".repeat(64) }]
    , packages: [{
      target: "pypi"
      , ecosystem: "pypi"
      , name: "shop"
      , version: "1.0.0"
      , profile: "native-library-v1"
      , role: "component"
      , runtimeIdentity: "5".repeat(64)
      , runtimeDelivery: "embedded"
      , requires: []
      , artifacts: [{ path: "archives/pypi/shop-0.fixture", bytes: archive.length, sha256: sha256(archive) }]
    }]
  });

  // Stand in for the native engine: open the staged capture as the engine does, record what it
  // was given, and write a package set where the engine writes its output.
  const gate = async (output, { beforeOpen = null, afterBuild = null } = {}) => {
    const engines = [];
    const runner = { capture: async call => {
      if(call.command === "git") return processBuildRunner.capture(call);
      if(call.command !== "nix") throw Object.assign(new Error(`${call.command} is unavailable`), { code: "ENOENT" });
      if(!call.args.includes("run")) return { code: 0, stdout: "nix (Nix) 2.24.11\n", stderr: "" };
      const value = flag => call.args[call.args.indexOf(flag) + 1];
      const requestPath = value("--request"), component = value("--component");
      const request = JSON.parse(await readFile(requestPath, "utf8"));
      const staged = join(requestPath, "..", "lake", "packages", names.remote, "lib", `${names.remote}.lean`);
      await beforeOpen?.({ staged, index: engines.length });
      const opened = await openStagedLakeCapture({ requestPath, expectedSha256: request.lakeSnapshotSha256, componentRoot: component });
      // The engine's next check: the capture's project has the source identity the request pins.
      const inventory = await inspectLeanProject(opened.projectRoot);
      assert.deepEqual([inventory.configurationRecord.sha256, inventory.sourceTreeSha256], [request.configurationSha256, request.sourceTreeSha256]);
      engines.push({
        component
        , snapshot: request.lakeSnapshotSha256
        , project: opened.projectRoot
        , checkout: (await readdir(component)).sort()
        , dependency: await readFile(staged, "utf8")
        , pathDependency: await readFile(join(requestPath, "..", "lake", "packages", names.local, `${names.local}.lean`), "utf8")
      });
      await copyPackageSetHandoff(handoff.root, value("--output"));
      await writeFile(join(value("--output"), "native-release.json"), JSON.stringify({ schemaVersion: 1, profile: "native-library-v1" }));
      await afterBuild?.({ index: engines.length });
      return { code: 0, stdout: "", stderr: "" };
    } };
    t.after(() => rm(output, { recursive: true, force: true }));
    const run = runPackageSetReproducibilityGate({
      projectRoot: root
      , outputRoot: output
      , environment: {}
      , runner
      , build: options => buildCanonicalProject({ ...options, runner })
      , now: () => 0
      , targets: ["pypi"]
    });
    return { engines, run };
  };

  const { engines, run } = await gate(join(directory, "gate"));
  const passed = await run;
  assert.equal(passed.result, "passed");
  assert.equal(engines.length, 2);
  for(const engine of engines)
  {
    // The checkout is clean: no `.lake`, and no path dependency beside it.
    assert.ok(!engine.checkout.includes(".lake") && engine.checkout.includes(`${names.root}.lean`), "the engine was given a clean checkout");
    await assert.rejects(readFile(join(engine.component, "..", "local", `${names.local}.lean`)), error => error.code === "ENOENT");
    // The dependencies came from the author's verified capture, and the engine builds that capture.
    assert.equal(engine.snapshot, authored.sha256, "the request pins the capture of the author's tree");
    assert.equal(engine.dependency, pinned);
    assert.equal(engine.pathDependency, await readFile(join(local, `${names.local}.lean`), "utf8"));
    assert.notEqual(engine.project, engine.component, "the engine builds the capture's project, not the checkout");
  }
  assert.notEqual(engines[0].component, engines[1].component, "two independent checkouts");
  const report = JSON.parse(await readFile(passed.report, "utf8"));
  assert.deepEqual(report.builds.map(item => [item.builder.mode, item.builder.transport]), [["isolated", "nix"], ["isolated", "nix"]]);
  assert.deepEqual(report.differences, []);
  assert.equal(JSON.parse(await readFile(join(passed.release, "builder-identity.json"), "utf8")).lakeSnapshot.sha256, authored.sha256);

  // The author's cached dependency changes while the second build runs. That build still used the
  // capture, and the gate refuses to authorize a release whose source moved underneath it.
  const moved = await gate(join(directory, "gate-moved"), {
    afterBuild: async ({ index }) => { if(index === 2) await writeFile(dependency, "def changed := 99\n"); }
  });
  await assert.rejects(moved.run, error => ["lake-source-drift", "lake-git-drift"].includes(error.code));
  assert.deepEqual(moved.engines.map(engine => engine.dependency), [pinned, pinned], "both builds used the captured bytes");
  await assert.rejects(readFile(join(directory, "gate-moved", "release-authorization.json")), error => error.code === "ENOENT");
  await writeFile(dependency, pinned);

  // Staged bytes that differ from the pinned capture stop the engine before it builds.
  const tampered = await gate(join(directory, "gate-tampered"), {
    beforeOpen: async ({ staged, index }) => { if(index === 1) await writeFile(staged, "def changed := 99\n"); }
  });
  await assert.rejects(tampered.run, error => error instanceof ReproducibilityGateError);
  assert.equal(tampered.engines.length, 1, "the second engine built nothing");
  assert.equal(JSON.parse(await readFile(join(directory, "gate-tampered", "evidence", "reproducibility.json"), "utf8")).result, "failed");
  await assert.rejects(readFile(join(directory, "gate-tampered", "release-authorization.json")), error => error.code === "ENOENT");
});

test("a dry run of a project with effects reproduces its npm package whether or not the target is named", async t => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-gate-selection-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  // Host imports make this an npm package with effects. The other project has none.
  const effects = join(scratch, "effects"), plain = join(scratch, "plain");
  await cp("tests/fixtures/javascript-host-meter", effects, { recursive: true });
  await mkdir(plain);
  for(const file of ["OnboardingSmall.lean", "lakefile.toml", "lean-toolchain"])
    await writeFile(join(plain, file), await readFile(join("tests/fixtures/onboarding/small", file)));
  await writeFile(join(plain, "lean-bridge.exports.json"), JSON.stringify({ schemaVersion: 1, modules: ["OnboardingSmall"] }));
  const gates = Object.fromEntries(["reference", "packageSet", "component"].map(name => [name, async options => ({ gate: name, targets: options.targets })]));
  const select = (projectRoot, targets) => runSelectedReproducibilityGate({ projectRoot, ...(targets === undefined ? {} : { targets }) }, gates);

  // With no target named, the package set to reproduce is the one `--target npm` names.
  const named = await select(effects, ["npm"]);
  assert.deepEqual(named, { gate: "packageSet", targets: ["npm"] });
  assert.deepEqual(await select(effects, []), named);
  assert.deepEqual(await select(effects, undefined), named);
  // The package-set gate still refuses a request that names nothing, before it writes anything.
  await assert.rejects(runPackageSetReproducibilityGate({ projectRoot: effects, outputRoot: join(scratch, "gate"), targets: [] })
    , error => error.code === "unknown-package-target");
  assert.deepEqual(await readdir(scratch), ["effects", "plain"]);
  // Named targets pass through as written, and a project without effects keeps the component gate.
  assert.deepEqual(await select(effects, ["php-wasm"]), { gate: "packageSet", targets: ["php-wasm"] });
  assert.deepEqual(await select(plain, ["pypi", "npm"]), { gate: "packageSet", targets: ["pypi", "npm"] });
  assert.equal((await select(plain, [])).gate, "component");
  assert.equal((await select(plain, ["npm"])).gate, "component");
});

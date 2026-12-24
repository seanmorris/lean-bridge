/**
 * Tests the engine execution request behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { syncBuiltinESMExports } from "node:module";
import fs from "node:fs/promises";
import { assembleComponentNpmRuntime } from "../src/release/component-npm-package.mjs";
import { executeComponentEngineRequest } from "../src/build/component-engine.mjs";
import { canonicalJson } from "../src/capsule/node.mjs";
import test from "node:test";
import { collectModuleClosure } from "./helpers/module-closure.mjs";
import "./helpers/component-engine-closure-history-tests.mjs";
import "./helpers/core-source-boundary-closure-tests.mjs";

import { analyzeLeanProject } from "../src/analyze/lean-project.mjs";
import { prepareComponentBuildPlan } from "../src/build/component-plan.mjs";
import { generateCompilerAdapters } from "../src/build/compiler-adapters.mjs";
import { prepareComponentCompilationPlan, writeComponentCompilationInputs } from "../src/build/component-compilation-plan.mjs";
import {
	createEngineExecutionRequest,
	engineIdentityFiles,
	identifyBuildEngine,
	npmPackRequest,
	EngineExecutionRequestError,
	readVerifiedEngineExecutionRequest,
	validateEngineExecutionRequest,
	writeEngineExecutionRequest,
} from "../src/build/engine-execution-request.mjs";

const prepare = async ({ projectRoot, scratch }) => {
	const analysis = await analyzeLeanProject(projectRoot);
	const componentPlan = await prepareComponentBuildPlan({ projectRoot, engineRoot: process.cwd(), targets: ["npm"] });
	const compilerAdapters = generateCompilerAdapters({ analysis, componentPlan });
	const compilationPlan = await prepareComponentCompilationPlan({ projectRoot, analysis, componentPlan, compilerAdapters });
	const inputRoot = join(scratch, "component");
	await writeComponentCompilationInputs({ projectRoot, outputRoot: inputRoot, analysis, componentPlan, compilerAdapters });
	return { componentPlan, compilationPlan, inputRoot };
};

test("npm packing rejects changed inputs and undeclared runtime files before writing any archives", async t => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-pack-request-"));
	t.after(() => rm(scratch, { recursive: true, force: true }));
	const engineRoot = process.cwd();
	const inputRoot = join(scratch, "input"), runtime = join(scratch, "runtime");
	const requestPath = join(scratch, "npm-pack-request.json"), outputRoot = join(scratch, "output");
	await mkdir(inputRoot);
	await mkdir(runtime);
	await writeFile(join(inputRoot, "component"), "first");
	await writeFile(join(runtime, "main.mjs"), "module");
	await writeFile(join(runtime, "main.wasm"), "binary");
	const request = await npmPackRequest("owned", engineRoot, inputRoot, runtime);
	await writeFile(requestPath, canonicalJson(request));
	const reject = async () => {
		await assert.rejects(executeComponentEngineRequest({ engineRoot, requestPath, inputRoot, outputRoot }), { code: "invalid-npm-pack-request" });
		await assert.rejects(readFile(outputRoot), { code: "ENOENT" });
	};
	await writeFile(join(inputRoot, "component"), "second");
	await reject();
	await writeFile(join(inputRoot, "component"), "first");
	await writeFile(join(runtime, "main.wasm"), "changed");
	await reject();
	await writeFile(join(runtime, "main.wasm"), "binary");
	await writeFile(join(runtime, "extra"), "unauthorized");
	await reject();
});

test("the Nix component engine source boundary closes the executable module graph", async t => {
  const boundary = JSON.parse(await readFile("nix/component-engine-source-boundary.json", "utf8"));
  const dataFiles = ["poc/lean-link-spike/graph-lock.json", "poc/lean-link-spike/component_scalar.h", "src/build/ResolveLakeWorkspace.lean", "src/analyze/NativeExports.lean"];
  assert.ok(boundary.includedFiles.includes("src/build/ResolveLakeWorkspace.lean"));
  assert.ok(boundary.includedFiles.includes("src/analyze/NativeExports.lean"));
  assert.match(await readFile("src/build/lean-component-compiler.mjs", "utf8"), /"src\/analyze\/NativeExports\.lean"/);
  assert.match(await readFile("src/build/lake-workspace.mjs", "utf8"), /new URL\("ResolveLakeWorkspace\.lean", import\.meta\.url\)/);
  // The runtime assembler also reads files as package payloads rather than imports.
  const required = new Set([...dataFiles, ...await collectModuleClosure("scripts/run-component-engine.mjs")]);
  const core = JSON.parse(await readFile("nix/core-source-boundary.json", "utf8"));
  const original = fs.readFile;
  const read = t.mock.method(fs, "readFile", (path, ...args) => {
    if(path instanceof URL)
    {
      const file = relative(process.cwd(), fileURLToPath(path));
      if(!core.includedFiles.includes(file)) required.add(file);
    }
    return original(path, ...args);
  });
  syncBuiltinESMExports();
  try
  {
    await assembleComponentNpmRuntime({ mainModule: Buffer.alloc(0), mainWasm: Buffer.alloc(0), runtimeRequirement: {} });
  }
  finally
  {
    read.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(boundary.includedFiles.slice().sort(), [...required].sort());
});

test("the filtered Nix engine retains every input needed to authenticate a host request", async t => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-filtered-engine-"));
	t.after(() => rm(scratch, { recursive: true, force: true }));
	const boundary = JSON.parse(await readFile("nix/component-engine-source-boundary.json", "utf8"));
	const core = JSON.parse(await readFile("nix/core-source-boundary.json", "utf8"));
	assert.deepEqual(boundary.identityFiles, [...engineIdentityFiles]);
	for(const path of new Set([...boundary.includedFiles, ...boundary.identityFiles, ...core.includedFiles, ...core.includedDirectoryPrefixes]))
	{
		await mkdir(dirname(join(scratch, path)), { recursive: true });
		await cp(path, join(scratch, path), { recursive: true });
	}
	assert.deepEqual(await identifyBuildEngine(scratch), await identifyBuildEngine(process.cwd()));
	const source = await readFile("flake.nix", "utf8");
	const filter = source.slice(source.indexOf("componentEngineSource = builtins.path"), source.indexOf("portablePackages = rec"));
	assert.match(filter, /componentEngineSourceBoundary\.identityFiles/);
	assert.match(filter, /coreSourceBoundary\.includedFiles/);
	assert.match(filter, /coreSourceBoundary\.includedDirectoryPrefixes/);
	assert.match(filter, /includedDirectory \|\| parentDirectory \|\| parentFile/);
});

test("the filtered Nix engine imports its real module graph and refuses omitted refinement dependencies", async t => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-filtered-engine-imports-"));
	t.after(() => rm(scratch, { recursive: true }));
	const boundary = JSON.parse(await readFile("nix/component-engine-source-boundary.json", "utf8"));
	const core = JSON.parse(await readFile("nix/core-source-boundary.json", "utf8"));
	for(const path of new Set([...boundary.includedFiles, ...boundary.identityFiles, ...core.includedFiles, ...core.includedDirectoryPrefixes]))
	{
		await mkdir(dirname(join(scratch, path)), { recursive: true });
		await cp(path, join(scratch, path), { recursive: true });
	}
	const entries = ["src/build/component-engine.mjs"
		, "src/build/lean-component-compiler.mjs"
		, "src/build/engine-execution-request.mjs"
		, "src/build/javascript-wasm-owned-engine.mjs"];
	const run = () => spawnSync(process.execPath, ["--input-type=module", "-e"
		, "for (const path of process.argv.slice(1)) await import(path);"
		, ...entries.map(path => pathToFileURL(join(scratch, path)).href)]
	, { cwd: scratch, encoding: "utf8", env: { PATH: "/unavailable" }, timeout: 30_000 });
	const complete = run();
	assert.equal(complete.status, 0, complete.stderr); assert.equal(complete.stdout, ""); assert.equal(complete.stderr, "");
	const dependencies = ["src/abi/generic-specialization.mjs"
		, "src/abi/owned-refinement-model.mjs"
		, "src/build/component-fin-guards.mjs"
		, "src/build/component-recursive-diagnostics.mjs"
		, "src/build/component-refinement-mirrors.mjs"
		, "src/build/refinement-mirrors.mjs"
		, "src/build/owned-refinement-carriers.mjs"];
	for(const path of dependencies)
	{
		const file = join(scratch, path), omitted = file + ".omitted";
		await rename(file, omitted);
		try
		{
			const missing = run(); assert.equal(missing.status, 1);
			assert.ok(missing.stderr.includes("ERR_MODULE_NOT_FOUND"));
			assert.ok(missing.stderr.includes(file), path);
		}
		finally
		{ await rename(omitted, file); }
	}
	assert.equal(run().status, 0);
});

test("one closed execution request names engine, component, source, output, cache, and targets", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-engine-request-"));
  try
{
    const prepared = await prepare({ projectRoot: "tests/fixtures/onboarding/small", scratch });
      const request = await createEngineExecutionRequest({
        engineRoot: process.cwd()
        , ...prepared
        , cachePolicy: "refresh"
      , targets: ["npm"]
      });
    assert.equal(validateEngineExecutionRequest(request.document), true);
    assert.equal(request.document.component.id, "onboarding-small@1.0.0");
    assert.equal(request.document.source.readOnly, true);
    assert.equal(request.document.cache.policy, "refresh");
    assert.deepEqual(request.document.targets, ["npm"]);
    assert.equal(request.document.policies.sameRequestBytes, true);
    assert.ok(request.document.output.authorizedFiles.includes("binding/binding-ir.json"));
    assert.ok(request.document.output.authorizedFiles.some(path => path.endsWith(".so.wasm")));
    assert.match(request.sha256, /^[0-9a-f]{64}$/);
    const engineFiles = new Set(request.engine.files.map(file => file.path));
    const boundary = JSON.parse(await readFile("nix/component-engine-source-boundary.json", "utf8"));
    for(const path of boundary.includedFiles) assert.ok(engineFiles.has(path), `engine identity omits ${path}`);
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("request bytes and identities survive checkout relocation", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-engine-request-root-"));
  try
{
    const relocated = join(scratch, "source");
    await cp("tests/fixtures/onboarding/small", relocated, { recursive: true });
    const first = await prepare({ projectRoot: "tests/fixtures/onboarding/small", scratch: join(scratch, "first") });
    const second = await prepare({ projectRoot: relocated, scratch: join(scratch, "second") });
    const firstRequest = await createEngineExecutionRequest({ engineRoot: process.cwd(), ...first, targets: ["npm"] });
    const secondRequest = await createEngineExecutionRequest({ engineRoot: process.cwd(), ...second, targets: ["npm"] });
    assert.equal(firstRequest.sha256, secondRequest.sha256);
    assert.deepEqual(firstRequest.document, secondRequest.document);
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("the engine rejects source drift before compilation", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-engine-request-drift-"));
  try
{
    const prepared = await prepare({ projectRoot: "tests/fixtures/onboarding/small", scratch });
    const requestPath = join(scratch, "request.json");
    await writeEngineExecutionRequest({ output: requestPath, engineRoot: process.cwd(), ...prepared, targets: ["npm"] });
    const sourcePath = join(prepared.inputRoot, "source/OnboardingSmall.lean");
    await chmod(sourcePath, 0o644);
    await writeFile(sourcePath, "def changed := true\n");
    await chmod(sourcePath, 0o444);
    await assert.rejects(
      readVerifiedEngineExecutionRequest({ requestPath, engineRoot: process.cwd(), inputRoot: prepared.inputRoot }),
      error => error instanceof EngineExecutionRequestError && error.code === "component-input-identity-drift",
    );
} finally
{
    await rm(scratch, { recursive: true, force: true });
}
});

test("the execution request schema closes backend paths and policy", async () => {
  const schema = JSON.parse(await readFile("schema/engine-execution-request.schema.json", "utf8"));
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.engine.additionalProperties, false);
  assert.equal(schema.properties.component.additionalProperties, false);
  assert.equal(schema.properties.output.additionalProperties, false);
  assert.equal(schema.properties.policies.additionalProperties, false);
});

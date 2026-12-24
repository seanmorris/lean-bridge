/**
 * Entry point for the locked npm effects engine. The flake runs it from an empty environment
 * with its own Lean, Emscripten, and component runtime, and nothing from the caller's PATH.
 *
 * `--request REQUEST --component SOURCE --output NEW_DIRECTORY [--engine ROOT] [--backend NAME]`
 * builds the npm package of a project with synchronous IO, host imports, tasks or async
 * iterators, or the PHP-Wasm package of class bindings over the same runtime. The request is
 * closed. Before compiling anything the engine checks the Lake capture staged beside the request
 * against the digest the request pins, and recomputes the configuration and source tree hashes
 * from that capture. Tasks and async iterators use the flake's threaded SDK, and their request
 * pins no prepared runtime.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readExportConfiguration } from "../src/analyze/export-configuration.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { openStagedLakeCapture } from "../src/build/lake-dependency-snapshot.mjs";
import { processBuildRunner } from "../src/build/process-runner.mjs";
import { buildJavaScriptIOProject } from "../src/build/javascript-wasm-io-project.mjs";
import { resolveBuildPolicy } from "../src/build/canonical-build.mjs";
import { describeComponentEngineFailure, encodeComponentEngineFailure } from "../src/build/component-engine-failure.mjs";

// Any failure, a refusal below included, ends stderr with the one structured line the front door
// decodes, as in the component engine, so the CLI reports its code and message.
process.on("uncaughtException", error => {
	process.stderr.write(describeComponentEngineFailure(error) + encodeComponentEngineFailure(error));
	process.exitCode = 1;
});

// Two runtimes, kept apart: the flake gives the compiler's Lean runtime closure as
// LEAN_BRIDGE_JS_TARGET_RUNTIME, and LEAN_BRIDGE_RUNTIME_ROOT below names only the packaged
// main.mjs and main.wasm. Without the first, compiler code would fall back to the second.
if(!process.env.LEAN_BRIDGE_JS_TARGET_RUNTIME)
	throw new Error("The npm effects engine needs LEAN_BRIDGE_JS_TARGET_RUNTIME, the compiler's Lean runtime from the flake");
if(process.env.LEAN_BRIDGE_RUNTIME_ROOT !== undefined)
	throw new Error("The npm effects engine sets LEAN_BRIDGE_RUNTIME_ROOT itself, to the staged runtime the request pins");

const requestKind = "lean-bridge-npm-effects-build-request";
const allowed = new Set(["--request", "--component", "--output", "--engine", "--backend"]);
const flags = new Map();
for(let index = 2; index < process.argv.length; index += 2)
{
	const flag = process.argv[index];
	if(!allowed.has(flag) || !process.argv[index + 1] || flags.has(flag))
		throw new Error("Usage: lean-bridge-npm-effects-engine --request REQUEST --component SOURCE --output NEW_DIRECTORY");
	flags.set(flag, process.argv[index + 1]);
}
for(const required of ["--request", "--component", "--output"])
	if(!flags.has(required)) throw new Error(`The npm effects engine needs ${required}`);

const request = JSON.parse(await readFile(flags.get("--request"), "utf8"));
const fields = ["configurationSha256", "kind", "lakeSnapshotSha256", "runtime", "schemaVersion", "sourceTreeSha256", "target"];
const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
if(!request || typeof request !== "object" || Array.isArray(request)
	|| JSON.stringify(Object.keys(request).sort()) !== JSON.stringify(fields)
	|| request.schemaVersion !== 1 || request.kind !== requestKind
	|| ![request.configurationSha256, request.sourceTreeSha256, request.lakeSnapshotSha256].every(hash)
	|| (request.runtime !== null && (typeof request.runtime !== "object"
		|| JSON.stringify(Object.keys(request.runtime).sort()) !== JSON.stringify(["mainModuleSha256", "mainWasmSha256"])
		|| !hash(request.runtime.mainModuleSha256) || !hash(request.runtime.mainWasmSha256)))
	|| !["npm", "php-wasm"].includes(request.target))
	throw new Error("The npm effects build request must be closed: schemaVersion 1, kind, configurationSha256, sourceTreeSha256, lakeSnapshotSha256, the runtime hashes or null, and an npm or php-wasm target");

// The single-threaded runtime a package embeds arrives beside the request; it must be the one
// pinned. A request for tasks or async iterators pins none: that package embeds the flake's
// threaded runtime.
const runtimeRoot = join(dirname(resolve(flags.get("--request"))), "runtime");
for(const [name, expected] of request.runtime === null ? [] : [["main.mjs", request.runtime.mainModuleSha256], ["main.wasm", request.runtime.mainWasmSha256]])
	if(createHash("sha256").update(await readFile(join(runtimeRoot, name))).digest("hex") !== expected)
		throw new Error(`The staged shared runtime ${name} differs from the one the build request pinned`);

// Build only the source the front door pinned. It staged that capture beside the request, with
// every locked dependency, so a clean checkout without `.lake` builds the same bytes. The checkout
// given as the component must hold the captured root files.
const { snapshot, projectRoot } = await openStagedLakeCapture({
	requestPath: flags.get("--request")
	, expectedSha256: request.lakeSnapshotSha256
	, componentRoot: flags.get("--component")
});
const inventory = await inspectLeanProject(projectRoot);
if(inventory.configurationRecord.sha256 !== request.configurationSha256 || inventory.sourceTreeSha256 !== request.sourceTreeSha256)
	throw new Error("The source given to the npm effects engine differs from the source the build request pinned");
const record = await readExportConfiguration(projectRoot);
if(record.sha256 !== request.configurationSha256) throw new Error("The export configuration changed after the request was checked");
// Tasks and async iterators build against the flake's threaded SDK, made with this engine's
// Emscripten so the compiler it records is the one compiling here.
const threaded = Boolean(record.configuration.taskExports?.length || record.configuration.asyncIterators?.length);
if(threaded && !process.env.LEAN_BRIDGE_JS_TASK_INPUTS)
	throw new Error("The npm effects engine needs LEAN_BRIDGE_JS_TASK_INPUTS, the flake's threaded SDK, to build tasks");
if(threaded !== (request.runtime === null))
	throw new Error("The build request must pin the prepared shared runtime exactly when the package embeds it, which a package with tasks or async iterators does not");

// Inside the engine the only tools are the engine's own, so its host route is the locked build.
const policy = resolveBuildPolicy({ environment: { LEAN_BRIDGE_BUILD_BACKEND: "host" }, routes: ["npm-effects"] });
const engineRoot = resolve(flags.get("--engine") ?? fileURLToPath(new URL("..", import.meta.url)));
const result = await buildJavaScriptIOProject({
	projectRoot
	, engineRoot
	, outputRoot: resolve(flags.get("--output"))
	, environment: threaded ? { ...process.env } : { ...process.env, LEAN_BRIDGE_RUNTIME_ROOT: runtimeRoot }
	, runner: processBuildRunner
	, cache: { policy: "off", directory: null }
	, record
	, threaded
	// PHP-Wasm packages with effects are PHP class bindings over the same JavaScript-Wasm runtime.
	, phpWasm: request.target === "php-wasm"
	, lakeSnapshot: snapshot
	, policy
	, onProgress: event => process.stderr.write(`${event.message}\n`)
});
process.stdout.write(`${JSON.stringify({ output: result.output, profile: result.profile, packages: result.packages })}\n`);
